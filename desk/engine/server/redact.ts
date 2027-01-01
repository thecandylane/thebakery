// Redaction before an agent's output is logged or sent. 24 rules, in this order: a key a rule knows
// becomes [REDACTED:<kind>]. Second line only: never print the environment is the first.
// ponytail: base64-wrapped secrets, rare short password flags and binary values pass.
const RULES: [RegExp, string][] = ([
  ["(^|[^A-Za-z0-9_]|\\\\[nrt])sk-ant-[A-Za-z0-9_-]{10,}", "g", "$1[REDACTED:anthropic]"],
  ["(^|[^A-Za-z0-9_]|\\\\[nrt])sk-(?:(?:proj|svcacct|admin)-[A-Za-z0-9_-]{20,}|[A-Za-z0-9]{20,})", "g", "$1[REDACTED:openai]"],
  ["(^|[^A-Za-z0-9_]|\\\\[nrt])xai-[A-Za-z0-9]{20,}", "g", "$1[REDACTED:xai]"],
  ["(^|[^A-Za-z0-9_]|\\\\[nrt])[rs]k_(?:live|test)_[A-Za-z0-9]{16,}", "g", "$1[REDACTED:stripe]"],
  ["(^|[^A-Za-z0-9_]|\\\\[nrt])(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{22,})", "g", "$1[REDACTED:github]"],
  ["(^|[^A-Za-z0-9_]|\\\\[nrt])(?:AKIA|ASIA)[A-Z0-9]{16}\\b", "g", "$1[REDACTED:aws]"],
  ["(^|[^A-Za-z0-9_]|\\\\[nrt])(?:xox[abposr]|xapp)-[A-Za-z0-9-]{10,}", "g", "$1[REDACTED:slack]"],
  ["(^|[^A-Za-z0-9_]|\\\\[nrt])AIza[A-Za-z0-9_-]{35}", "g", "$1[REDACTED:google]"],
  ["(^|[^A-Za-z0-9_]|\\\\[nrt])AGE-SECRET-KEY-1[A-Z0-9]{58}", "g", "$1[REDACTED:age]"],
  ["(^|[^A-Za-z0-9_]|\\\\[nrt])rrsi_[A-Za-z0-9_-]{43}", "g", "$1[REDACTED:stand-in]"],
  ["-----BEGIN [A-Z ]*PRIVATE KEY(?: BLOCK)?-----.*?-----END [A-Z ]*PRIVATE KEY(?: BLOCK)?-----", "gs", "[REDACTED:pem]"],
  ["-----BEGIN [A-Z ]*PRIVATE KEY(?: BLOCK)?-----[A-Za-z0-9+/=\\s\\\\:,.-]*", "g", "[REDACTED:pem]"],
  ["(^|[^A-Za-z0-9_]|\\\\[nrt])eyJ[A-Za-z0-9_-]{6,}\\.[A-Za-z0-9_-]{6,}\\.[A-Za-z0-9_-]*", "g", "$1[REDACTED:jwt]"],
  ["((?:^|[^A-Za-z0-9_]|\\\\[nrt])bearer\\s+)[A-Za-z0-9._~+/=-]{8,}", "gi", "$1[REDACTED:bearer]"],
  ["(authorization\\\\*[\\x22\\x27]?[ \\t]*[:=][ \\t]*\\\\*[\\x22\\x27]?)basic\\s+[A-Za-z0-9+/=]{8,}", "gi", "$1[REDACTED:basic]"],
  ["(authorization\\\\*[\\x22\\x27]?[ \\t]*[:=][ \\t]*\\\\*[\\x22\\x27]?token\\s+)[A-Za-z0-9._~+/=-]{8,}", "gi", "$1[REDACTED:git-token]"],
  ["(x-api-key\\\\*[\\x22\\x27]?[ \\t]*[:=][ \\t]*\\\\*[\\x22\\x27]?)[^\\s\\x22\\x27,;]+", "gi", "$1[REDACTED:x-api-key]"],
  ["(--(?:(?:http-|ftp-|proxy-)?password|passwd|token|api-key|apikey|secret|client-secret|auth-token|access-token)(?:=|[ \\t]+))(?:\\\\*\\x22[^\\x22]*\\x22|\\\\*\\x27[^\\x27]*\\x27|[^\\s\\x22\\x27]+)", "gi", "$1[REDACTED:flag]"],
  ["((?:^|[^A-Za-z0-9_]|\\\\[nrt])[A-Za-z][A-Za-z0-9+.-]*://[^\\s/?#@:\\[\\x22\\x27]*:)[^\\s/?#\\x22\\x27]+@", "g", "$1[REDACTED:url-password]@"],
  ["((?:^|[^A-Za-z0-9_]|\\\\[nrt])(?:-[uU]|--(?:proxy-)?user)[ \\t]+\\\\*[\\x22\\x27]?[^\\s\\x22\\x27:]+:)[^\\s\\x22\\x27]+", "g", "$1[REDACTED:flag]"],
  ["((?:^|[^A-Za-z0-9_]|\\\\[nrt])(?:api_?key|access_?token|auth_?token|refresh_?token|client_?secret|private_?key|secret|token|passw(?:or)?d|sshpass|rediscli_auth|[a-z0-9_]*(?:_key|_token|_secret|_pass(?:wd)?|_pwd|password))\\\\*[\\x22\\x27]?[ \\t]*[=:][ \\t]*)(?:\\\\*\\x22[^\\x22]*\\x22|\\\\*\\x27[^\\x27]*\\x27|[^\\s\\x22\\x27,;]+)", "gi", "$1[REDACTED:env]"],
  ["((?:^|[^A-Za-z0-9_]|\\\\[nrt])(?:sshpass(?:[ \\t]+-(?:[fdP][ \\t]*[^\\s|;&-][^\\s|;&]*|[evhV][^\\s|;&]*))*[ \\t]+-p[ \\t]*|redis-cli(?:[ \\t]+[^\\s|;&]+)*?[ \\t]+(?:-a|--pass)[ \\t]+|(?:docker|podman|nerdctl|buildah|skopeo|oras|helm[ \\t]+registry)[ \\t]+login(?:[ \\t]+[^\\s|;&]+)*?[ \\t]+-p(?:=|[ \\t]*)))(?:\\\\*\\x22[^\\x22]*\\x22|\\\\*\\x27[^\\x27]*\\x27|[^\\s\\x22\\x27\\\\][^\\s\\x22\\x27]*|\\\\+[^nrt\\s\\x22\\x27\\\\][^\\s\\x22\\x27]*)", "g", "$1[REDACTED:flag]"],
  ["((?:^|[^A-Za-z0-9_]|\\\\[nrt])(?:mysql|mysqldump|mysqladmin|mariadb|mariadb-dump|mariadb-admin)(?:[ \\t]+[^\\s|;&]+)*?[ \\t]+-p)(?:\\\\*\\x22[^\\x22]*\\x22|\\\\*\\x27[^\\x27]*\\x27|[^\\s\\x22\\x27\\\\][^\\s\\x22\\x27]*|\\\\+[^nrt\\s\\x22\\x27\\\\][^\\s\\x22\\x27]*)", "g", "$1[REDACTED:flag]"],
  ["((?:^|[^A-Za-z0-9_]|\\\\[nrt])-pass(?:in|out)?[ \\t]+\\\\*[\\x22\\x27]?pass:)(?:\\\\*\\x22[^\\x22]*\\x22|\\\\*\\x27[^\\x27]*\\x27|[^\\s\\x22\\x27\\\\][^\\s\\x22\\x27]*|\\\\+[^nrt\\s\\x22\\x27\\\\][^\\s\\x22\\x27]*)", "g", "$1[REDACTED:flag]"],
] as [string, string, string][]).map(([re, f, rep]) => [new RegExp(re, f), rep]);

export function redact(s: string): string {
  for (const [re, rep] of RULES) s = s.replace(re, rep);
  return s;
}
