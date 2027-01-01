"""Read WordPress.org archives without executing PHP. Usage: lab-plugin.py entries ZIP SLUG VERSION."""
import json
import re
import stat
import sys
import unicodedata
import zipfile
from pathlib import Path, PurePosixPath


def members(archive, slug, version):
    entries = archive.infolist()
    if len(entries) > 20000 or sum(i.file_size for i in entries) > 300 * 1024 * 1024:
        raise ValueError('Plugin archive is too large')
    names = set()
    headers = []
    for entry in entries:
        name = entry.filename.rstrip('/')
        parts = name.split('/')
        mode = stat.S_IFMT(entry.external_attr >> 16)
        normalized = unicodedata.normalize('NFD', name).casefold()
        if (parts[0] != slug or any(part in ('', '.', '..') for part in parts)
                or '\\' in name or ':' in name or any(ord(c) < 32 for c in name)
                or mode not in (0, stat.S_IFREG, stat.S_IFDIR) or normalized in names):
            raise ValueError('Unsafe member in plugin archive')
        names.add(normalized)
        if len(parts) == 2 and name.endswith('.php') and not entry.is_dir():
            header = archive.open(entry).read(8192).decode('utf-8', 'replace')
            if re.search(r'^[ \t/*#@]*Plugin Name\s*:', header, re.M | re.I):
                headers.append(re.search(r'^[ \t/*#@]*Version[ \t]*:[ \t]*([^\r\n]+)', header, re.M | re.I))
    if not any(m and re.split(r'\*/|\?>', m.group(1))[0].strip() == version for m in headers):
        raise ValueError('The plugin header does not match the requested version')
    return entries


# Preserve source offsets when removing HTML and comments. Strings are retained for literal hook and route names.
TOKEN = re.compile(r"/\*.*?\*/|//(?:(?!\?>)[^\n])*|\#(?!\[)(?:(?!\?>)[^\n])*|'(?:\\.|[^'\\])*'|\"(?:\\.|[^\"\\])*\"|`(?:\\.|[^`\\])*`|<<<[ \t]*(?P<quote>['\"]?)(?P<label>[a-zA-Z_]\w*)(?P=quote)[ \t]*\r?\n.*?^[ \t]*(?P=label)(?!\w)", re.S | re.M)
PHP_OPEN = re.compile(r'<\?(?:php(?=\s|$)|=)', re.I)
PHP_BOUNDARY = re.compile(TOKEN.pattern + r'|\?>', re.S | re.M)


def blank(text):
    return re.sub(r'[^\n]', ' ', text)


def php_only(source):
    """Blank the inline HTML, tags and comments without changing any offsets."""
    parts = []
    pos = 0
    while pos < len(source):
        opening = PHP_OPEN.search(source, pos)
        if opening is None:
            parts.append(blank(source[pos:]))
            break
        parts.append(blank(source[pos:opening.end()]))
        start = opening.end()
        closing = next((m for m in PHP_BOUNDARY.finditer(source, start) if m[0] == '?>'), None)
        if closing is None:
            parts.append(uncomment(source[start:]))
            break
        parts.extend((uncomment(source[start:closing.start()]), blank(closing[0])))
        pos = closing.end()
    return ''.join(parts)


def uncomment(source):
    return TOKEN.sub(lambda m: blank(m[0]) if m[0].startswith(('/*', '//', '#')) else m[0], source)


def code_only(source):
    return TOKEN.sub(lambda m: blank(m[0]), source)


def balanced(source, start, opening='(', closing=')'):
    depth = 0
    index = start
    while index < len(source):
        char = source[index]
        if char in "'\"`" or source.startswith('<<<', index):
            match = TOKEN.match(source, index)
            if match:
                index = match.end()
                continue
        if char == opening:
            depth += 1
        elif char == closing:
            depth -= 1
            if depth == 0:
                return index
        index += 1
    return None


def args_of(source):
    parts = []
    start = index = 0
    while index < len(source):
        char = source[index]
        if char in "'\"`" or source.startswith('<<<', index):
            match = TOKEN.match(source, index)
            if match:
                index = match.end()
                continue
        if char in '([{':
            stop = balanced(source, index, char, {'(': ')', '[': ']', '{': '}'}[char])
            if stop is not None:
                index = stop + 1
                continue
        if char == ',':
            parts.append(source[start:index].strip())
            start = index + 1
        index += 1
    parts.append(source[start:].strip())
    return parts


CAP = re.compile(r'\b(?:current_user_can|user_can)\s*\(')
NONCE = re.compile(r'\b(?:check_ajax_referer|check_admin_referer|wp_verify_nonce)\s*\(')
FUNCTION = re.compile(r'\bfunction\s+([\w]+)\s*\(')
REGISTER = re.compile(r'\b(add_action|add_shortcode|register_rest_route)\s*\(')


def early_guards(body, permission_callback=False):
    """Recognize the common straight-line guard prefix; leave other control flow unresolved."""
    guards = []
    source = code_only(body)
    pos = source.find('{') + 1
    if not pos:
        return guards
    while pos < len(source):
        pos += len(source[pos:]) - len(source[pos:].lstrip())
        match = re.match(r'if\s*\(\s*!\s*(current_user_can|user_can|wp_verify_nonce)\s*\(', source[pos:])
        if match:
            condition = source.find('(', pos)
            end = balanced(body, condition)
            call = source.find('(', pos + match.start(1))
            call_end = balanced(body, call)
            if end is None or call_end is None or body[call_end+1:end].strip():
                break
            tail = end + 1
            tail += len(source[tail:]) - len(source[tail:].lstrip())
            if source[tail:tail+1] == '{':
                stop = balanced(body, tail, '{', '}')
                if stop is None:
                    break
                statement = source[tail+1:stop].strip()
                next_pos = stop + 1
            else:
                stop = source.find(';', tail)
                if stop < 0:
                    break
                statement = source[tail:stop+1].strip()
                next_pos = stop + 1
            if not re.fullmatch(r'(?:return\b[^;]*|(?:wp_die|wp_send_json_error)\s*\([^;]*\))\s*;', statement):
                break
            guards.append(pos + match.start(1))
            pos = next_pos
            continue
        match = re.match(r'(check_ajax_referer|check_admin_referer)\s*\(', source[pos:])
        if match:
            call = source.find('(', pos)
            end = balanced(body, call)
            if end is None or not re.match(r'\s*;', source[end+1:]):
                break
            args = args_of(body[call+1:end])
            # check_ajax_referer only terminates by default or with an explicit true.
            if match[1] == 'check_ajax_referer' and len(args) > 2 and args[2].lower() != 'true':
                break
            guards.append(pos)
            pos = source.find(';', end) + 1
            continue
        match = re.match(r'return\s+(current_user_can|user_can)\s*\(', source[pos:])
        if match and permission_callback:
            call = source.find('(', pos)
            end = balanced(body, call)
            if end is not None and re.match(r'\s*;', source[end+1:]):
                guards.append(pos + match.start(1))
        break
    return guards


def checks(body, file, offset, pattern, permission_callback=False):
    if body is None:
        return {'status': 'unresolved', 'locations': []}
    guards = set(early_guards(body, permission_callback))
    hits = [{'file': file, 'line': offset + body.count('\n', 0, m.start()), 'early_guard': m.start() in guards} for m in pattern.finditer(code_only(body))]
    status = 'early guard observed' if any(h['early_guard'] for h in hits) else 'present in callback, path unverified' if hits else 'not observed in callback'
    return {'status': status, 'locations': hits}


def inventory(sources):
    functions = {}
    php = {file: php_only(raw) for file, raw in sources.items()}
    for file, source in php.items():
        for m in FUNCTION.finditer(code_only(source)):
            end = balanced(source, m.end() - 1)
            if end is None:
                continue
            brace = source.find('{', end)
            semi = source.find(';', end)
            if brace < 0 or 0 <= semi < brace:
                continue
            stop = balanced(source, brace, '{', '}')
            if stop is not None:
                functions.setdefault(m[1].lower(), []).append((source[brace:stop+1], file, source.count('\n', 0, brace) + 1))
    rows = []

    def row(kind, name, cb, source, file, pos, extra=None):
        found = None
        if cb:
            match = re.search(r"['\"](?:[\w\\]+::)?([\w]+)['\"]\s*[\]\)]*\s*$", cb)
            if match and len(functions.get(match[1].lower(), [])) == 1:
                found = functions[match[1].lower()][0]
            elif re.match(r'(?:static\s+)?function\s*\(', cb):
                at = source.find(cb, pos)
                found = (cb, file, source.count('\n', 0, at if at >= 0 else pos) + 1)
        body, path, line = found or (None, file, 0)
        rows.append({'kind': kind, 'name': name, 'file': file, 'line': source.count('\n', 0, pos) + 1,
                     'callback': cb[:300] if cb else None, 'capability': checks(body, path, line, CAP, kind == 'REST permission_callback'), 'nonce': checks(body, path, line, NONCE), **(extra or {})})

    for file, raw in sources.items():
        source = php[file]
        for m in REGISTER.finditer(code_only(source)):
            stop = balanced(source, m.end() - 1)
            if stop is None:
                continue
            args = args_of(source[m.end():stop])
            if len(args) < 2:
                continue
            name, cb = args[:2]
            if m[1] == 'add_action':
                kind = 'AJAX' if re.search(r'wp_ajax_', name) else 'Admin post' if re.search(r'admin_post_', name) else None
                if kind:
                    row(kind, name, cb, source, file, m.start())
            elif m[1] == 'add_shortcode':
                row('Shortcode', name, cb, source, file, m.start())
            elif len(args) > 2:
                # Each literal callback and permission_callback is recorded at its registration.
                for callback in re.finditer(r"['\"](permission_callback|callback)['\"]\s*=>\s*", args[2]):
                    values = args_of(args[2][callback.end():])
                    row('REST ' + callback[1], name + ' / ' + cb, values[0], source, file, m.start())
                if not re.search(r"['\"]callback['\"]\s*=>", args[2]):
                    row('REST', name + ' / ' + cb, None, source, file, m.start())
        for m in re.finditer(r'<form\b[^>]*>', raw, re.I | re.S):
            row('Form', m[0][:300], None, raw, file, m.start())
    return sorted(rows, key=lambda r: (r['file'], r['line'], r['kind']))


def main():
    op, path, slug, version, *rest = sys.argv[1:]
    if not re.fullmatch(r'[a-z0-9][a-z0-9-]{0,79}', slug):
        raise ValueError('Invalid slug')
    with zipfile.ZipFile(path) as archive:
        entries = members(archive, slug, version)
        if op == 'extract':
            archive.extractall(Path(rest[0]), entries)
        elif op == 'entries':
            sources = {str(PurePosixPath(i.filename).relative_to(slug)): archive.read(i).decode('utf-8', 'replace')
                       for i in entries if not i.is_dir() and i.filename.lower().endswith(('.php', '.inc', '.phtml', '.html', '.js'))}
            print(json.dumps({'plugin': slug, 'version': version, 'method': 'Source inventory; dynamic registrations, indirect calls and control flow require review.', 'entries': inventory(sources)}, indent=2))
        elif op != 'validate':
            raise ValueError('Unknown operation')


if __name__ == '__main__':
    main()
