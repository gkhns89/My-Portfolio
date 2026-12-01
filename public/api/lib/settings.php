<?php
// Panelden yönetilen site ayarları — şimdilik e-posta gönderimi (SMTP).
//
// Veri: portfolio-data/mail-settings.json  { host, port, secure, user, from, password: "v1:<şifreli>" }
// - Şifre AES-256-GCM ile şifrelenir (anahtar secret.key'den türetilir) ve API'den hiçbir zaman geri dönmez.
// - Sunucu adı ya da kullanıcı değişirse kayıtlı şifre silinir: ele geçirilmiş bir oturum sunucuyu
//   kendi adresine çevirip kayıtlı şifreyi oraya gönderttiremez.
// - Panelde ayar yoksa config.php'deki 'smtp' dizisi (varsa) kullanılır.
declare(strict_types=1);

const MAIL_PORTS = [465, 587, 25, 2525];

function mail_settings_file(): string
{
    return data_dir() . '/mail-settings.json';
}

function read_mail_settings(): array
{
    $file = mail_settings_file();
    if (!is_file($file)) {
        return [];
    }
    $data = json_decode((string) file_get_contents($file), true);
    return is_array($data) ? $data : [];
}

/** config.php'de 'mail_testing' => true: testlerde TLS'siz bağlantı ve her porta izin verir. */
function mail_testing(): bool
{
    return (config()['mail_testing'] ?? false) === true;
}

function mail_secret_key(): string
{
    return hash('sha256', 'smtp-password|' . quote_secret(), true);
}

function encrypt_secret(string $plain): string
{
    if (!function_exists('openssl_encrypt')) {
        fail(422, 'openssl_missing', 'Sunucuda OpenSSL eklentisi yok; şifre panelde saklanamıyor. config.php ile ayarlayın.');
    }
    $iv = random_bytes(12);
    $tag = '';
    $cipher = openssl_encrypt($plain, 'aes-256-gcm', mail_secret_key(), OPENSSL_RAW_DATA, $iv, $tag);
    return 'v1:' . base64_encode($iv . $tag . $cipher);
}

function decrypt_secret(string $stored): string
{
    if (!str_starts_with($stored, 'v1:') || !function_exists('openssl_decrypt')) {
        return '';
    }
    $raw = base64_decode(substr($stored, 3), true);
    if ($raw === false || strlen($raw) < 29) {
        return '';
    }
    $plain = openssl_decrypt(substr($raw, 28), 'aes-256-gcm', mail_secret_key(), OPENSSL_RAW_DATA, substr($raw, 0, 12), substr($raw, 12, 16));
    return $plain === false ? '' : $plain;
}

/** Panelde ayarlanmış SMTP (şifre çözülmüş) ya da null. */
function panel_smtp(): ?array
{
    $settings = read_mail_settings();
    if (($settings['host'] ?? '') === '') {
        return null;
    }
    $user = (string) ($settings['user'] ?? '');
    $password = isset($settings['password']) ? decrypt_secret((string) $settings['password']) : '';
    if ($user !== '' && $password === '') {
        throw new RuntimeException('SMTP şifresi kayıtlı değil. Ayarlar > E-posta bölümünde şifreyi yeniden girin.');
    }
    return [
        'host' => (string) $settings['host'],
        'port' => (int) ($settings['port'] ?? 465),
        'secure' => (string) ($settings['secure'] ?? 'ssl'),
        'user' => $user,
        'pass' => $password,
    ];
}

/** Kullanılacak SMTP: önce panel, sonra config.php; yoksa null (PHP mail()). */
function active_smtp(): ?array
{
    $panel = panel_smtp();
    if ($panel !== null) {
        return $panel;
    }
    $config = config()['smtp'] ?? null;
    return is_array($config) && ($config['host'] ?? '') !== '' ? $config : null;
}

/** Gönderen adres: panel → SMTP kullanıcısı → verilen yedek (eski teklif ayarı). */
function sender_address(string $fallback = ''): string
{
    $from = (string) (read_mail_settings()['from'] ?? '');
    if ($from !== '') {
        return $from;
    }
    try {
        $smtp = active_smtp();
    } catch (RuntimeException $e) {
        $smtp = null;
    }
    $user = (string) ($smtp['user'] ?? '');
    return filter_var($user, FILTER_VALIDATE_EMAIL) ? $user : $fallback;
}

function mail_settings_view(): array
{
    $settings = read_mail_settings();
    $config = config()['smtp'] ?? null;
    return [
        'host' => (string) ($settings['host'] ?? ''),
        'port' => (int) ($settings['port'] ?? 465),
        'secure' => (string) ($settings['secure'] ?? 'ssl'),
        'user' => (string) ($settings['user'] ?? ''),
        'from' => (string) ($settings['from'] ?? ''),
        'hasPassword' => isset($settings['password']) && decrypt_secret((string) $settings['password']) !== '',
        'configSmtp' => is_array($config) && ($config['host'] ?? '') !== '',
        'phpMail' => function_exists('mail'),
    ];
}

function handle_mail_settings_get(): void
{
    require_admin(false);
    send_json(200, ['settings' => mail_settings_view()], ['Cache-Control' => 'no-store']);
}

function handle_mail_settings_save(): void
{
    require_admin();
    $body = read_json_body();
    if (!($body instanceof stdClass)) {
        fail(422, 'invalid_content', 'Bilgiler eksik ya da hatalı.');
    }
    $string = fn (string $key) => isset($body->$key) && is_string($body->$key) ? trim($body->$key) : '';
    $host = strtolower($string('host'));
    $port = isset($body->port) && is_int($body->port) ? $body->port : 0;
    $secure = $string('secure') ?: 'ssl';
    $user = $string('user');
    $from = $string('from');
    $password = isset($body->password) && is_string($body->password) ? $body->password : '';

    $errors = [];
    $error = function (string $path, string $message) use (&$errors) {
        $errors[] = ['path' => $path, 'keyword' => 'custom', 'message' => $message];
    };
    if ($host !== '' && !preg_match('/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/', $host)) {
        $error('/host', 'Geçerli bir sunucu adı girin (ör. mail.ornek.com).');
    }
    if (strlen($host) > 253) {
        $error('/host', 'Sunucu adı çok uzun.');
    }
    if (mail_testing() ? ($port < 1 || $port > 65535) : !in_array($port, MAIL_PORTS, true)) {
        $error('/port', 'Port 465, 587, 25 ya da 2525 olmalı.');
    }
    if (!in_array($secure, mail_testing() ? ['ssl', 'tls', 'none'] : ['ssl', 'tls'], true)) {
        $error('/secure', 'Güvenlik SSL ya da STARTTLS olmalı.');
    }
    if (strlen($user) > 200) {
        $error('/user', 'Kullanıcı adı çok uzun.');
    }
    if ($from !== '' && (strlen($from) > 200 || !filter_var($from, FILTER_VALIDATE_EMAIL))) {
        $error('/from', 'Geçerli bir e-posta adresi girin.');
    }
    if (strlen($password) > 500 || preg_match('/[\r\n]/', $password)) {
        $error('/password', 'Şifre geçersiz.');
    }
    if ($errors) {
        fail(422, 'invalid_content', 'Bilgiler eksik ya da hatalı.', ['errors' => $errors]);
    }

    $old = read_mail_settings();
    $stored = $old['password'] ?? null;
    $cleared = false;
    if ($password !== '') {
        $stored = encrypt_secret($password);
    } elseif ($host !== ($old['host'] ?? '') || $user !== ($old['user'] ?? '')) {
        $cleared = $stored !== null;
        $stored = null; // farklı sunucu/kullanıcıya eski şifre gönderilmez
    }
    if ($host === '') {
        $stored = null;
    }

    $settings = ['host' => $host, 'port' => $port, 'secure' => $secure, 'user' => $user, 'from' => $from];
    if ($stored !== null) {
        $settings['password'] = $stored;
    }
    atomic_write(mail_settings_file(), json_encode($settings, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . "\n");
    @chmod(mail_settings_file(), 0600);
    send_json(200, ['settings' => mail_settings_view(), 'passwordCleared' => $cleared], ['Cache-Control' => 'no-store']);
}

function handle_mail_settings_test(): void
{
    require_admin();
    $body = read_json_body();
    $to = ($body instanceof stdClass && isset($body->to) && is_string($body->to)) ? trim($body->to) : '';
    if (!filter_var($to, FILTER_VALIDATE_EMAIL)) {
        fail(422, 'invalid_recipient', 'Deneme e-postasının gideceği geçerli bir adres girin.');
    }
    try {
        deliver_mail(sender_address(), $to, 'G.Codes — deneme e-postası', "Bu bir deneme e-postasıdır. E-posta gönderim ayarlarınız çalışıyor.\n");
    } catch (Throwable $e) {
        error_log('[api] deneme e-postası: ' . $e->getMessage());
        // 5xx değil: Cloudflare 502/504 gövdesini kendi sayfasıyla değiştiriyor
        fail(422, 'mail_failed', 'E-posta gönderilemedi: ' . $e->getMessage());
    }
    send_json(200, ['sent' => true]);
}
