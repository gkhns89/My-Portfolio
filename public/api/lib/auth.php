<?php
// Yönetici oturumu, CSRF ve giriş denemesi sınırı.
declare(strict_types=1);

const LOGIN_MAX_PER_CLIENT = 5;   // aynı istemciden pencere başına hatalı deneme
const LOGIN_MAX_TOTAL = 30;       // tüm istemcilerden toplam (dağıtık denemelere karşı)
const LOGIN_WINDOW_SECONDS = 900; // 15 dakika

function start_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    $host = $_SERVER['HTTP_HOST'] ?? '';
    $isLocal = preg_match('/^(localhost|127\.0\.0\.1)(:\d+)?$/', $host) === 1;

    // Paylaşımlı hostingte diğer sitelerin oturum temizliğinden etkilenmemek için kendi klasörü
    session_save_path(ensure_dir(data_dir() . '/sessions'));
    session_name('gc_admin');
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/api',
        'secure' => !$isLocal, // Cloudflare arkasında köken HTTP olsa da tarayıcı HTTPS görür
        'httponly' => true,
        'samesite' => 'Strict',
    ]);
    session_start();

    if (!empty($_SESSION['admin'])) {
        if (time() - ($_SESSION['last_activity'] ?? 0) > SESSION_IDLE_SECONDS) {
            $_SESSION = [];
            session_regenerate_id(true);
        } else {
            $_SESSION['last_activity'] = time();
        }
    }
}

function is_admin(): bool
{
    start_session();
    return !empty($_SESSION['admin']);
}

function require_admin(bool $checkCsrf = true): void
{
    if (!is_admin()) {
        fail(401, 'unauthorized', 'Oturum açmanız gerekiyor.');
    }
    if ($checkCsrf) {
        $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
        if (!is_string($token) || !hash_equals((string) ($_SESSION['csrf'] ?? ''), $token)) {
            fail(403, 'csrf', 'Güvenlik anahtarı geçersiz. Sayfayı yenileyin.');
        }
    }
}

function client_key(): string
{
    // Cloudflare arkasında gerçek istemci IP'si bu başlıkta. Başlık sahte olabilir; bu yüzden
    // istemci başına sınırın yanında toplam deneme sınırı da var.
    return hash('sha256', client_ip());
}

/** Giriş denemeleri: bootstrap.php'deki genel sınırlayıcının giriş için kullanımı. */
function with_login_attempts(callable $fn)
{
    return with_attempts('login-attempts.json', LOGIN_WINDOW_SECONDS, $fn);
}

function session_payload(): array
{
    return is_admin()
        ? ['authenticated' => true, 'csrfToken' => $_SESSION['csrf']]
        : ['authenticated' => false];
}

function handle_session(): void
{
    send_json(200, session_payload(), ['Cache-Control' => 'no-store']);
}

function handle_login(): void
{
    $hash = config()['admin_password_hash'] ?? '';
    if (!is_string($hash) || $hash === '') {
        fail(503, 'not_configured', 'Yönetim paneli henüz yapılandırılmadı (config.php yok).');
    }

    $body = read_json_body();
    $password = ($body instanceof stdClass && isset($body->password) && is_string($body->password)) ? $body->password : '';
    $key = client_key();

    $blocked = with_login_attempts(function (array &$list) use ($key) {
        $mine = count(array_filter($list, fn ($a) => ($a['k'] ?? '') === $key));
        return $mine >= LOGIN_MAX_PER_CLIENT || count($list) >= LOGIN_MAX_TOTAL;
    });
    if ($blocked) {
        fail(429, 'too_many_attempts', 'Çok fazla hatalı deneme. 15 dakika sonra tekrar deneyin.', [], ['Retry-After' => (string) LOGIN_WINDOW_SECONDS]);
    }

    if ($password === '' || !password_verify($password, $hash)) {
        with_login_attempts(function (array &$list, int $now) use ($key) {
            $list[] = ['k' => $key, 't' => $now];
        });
        usleep(300000); // kaba kuvvet denemelerini yavaşlat
        fail(401, 'invalid_credentials', 'Şifre hatalı.');
    }

    with_login_attempts(function (array &$list) use ($key) {
        $list = array_values(array_filter($list, fn ($a) => ($a['k'] ?? '') !== $key));
    });

    start_session();
    session_regenerate_id(true);
    $_SESSION['admin'] = true;
    $_SESSION['csrf'] = bin2hex(random_bytes(32));
    $_SESSION['last_activity'] = time();
    send_json(200, session_payload(), ['Cache-Control' => 'no-store']);
}

function handle_logout(): void
{
    require_admin();
    $_SESSION = [];
    $params = session_get_cookie_params();
    setcookie(session_name(), '', [
        'expires' => time() - 3600,
        'path' => $params['path'],
        'secure' => $params['secure'],
        'httponly' => true,
        'samesite' => 'Strict',
    ]);
    session_destroy();
    send_json(200, ['authenticated' => false], ['Cache-Control' => 'no-store']);
}
