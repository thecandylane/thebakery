<?php
// Run once inside the closed WordPress container, on a fresh database.
define('WP_INSTALLING', true);
require '/var/www/html/wp-load.php';
require_once ABSPATH . 'wp-admin/includes/upgrade.php';
$accounts = json_decode(file_get_contents('/tmp/lab-accounts.json'), true, 512, JSON_THROW_ON_ERROR);
$admin = $accounts[0];
wp_install('Practice Lab', $admin['user'], 'administrator@example.invalid', false, '', $admin['password']);
foreach (array_slice($accounts, 1) as $account) {
    $id = wp_insert_user(array(
        'user_login' => $account['user'], 'user_pass' => $account['password'],
        'user_email' => $account['user'] . '@example.invalid', 'role' => $account['role'],
    ));
    if (is_wp_error($id)) exit(1);
}
