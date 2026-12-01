<?php
// API yönlendiricisi (index.php sürüm kontrolünden sonra yükler).
declare(strict_types=1);


require __DIR__ . '/bootstrap.php';
require __DIR__ . '/SchemaValidator.php';
require __DIR__ . '/auth.php';
require __DIR__ . '/content.php';
require __DIR__ . '/media.php';
require __DIR__ . '/mailer.php';
require __DIR__ . '/settings.php';
require __DIR__ . '/quotes.php';

send_security_headers();

try {
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    $path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
    if (preg_match('#/api(/.*)?$#', $path, $match) !== 1) {
        fail(404, 'not_found', 'Bulunamadı.');
    }
    $route = rtrim($match[1] ?? '', '/');

    if (preg_match('#^/media/([^/]+)$#', $route, $media) === 1) {
        if ($method !== 'GET') {
            fail(405, 'method_not_allowed', 'Bu yöntem desteklenmiyor.', [], ['Allow' => 'GET']);
        }
        handle_media($media[1]);
    }

    // Teklifler: kimlik içeren yollar (sıra önemli — özel adlar kimlik desenine uymaz)
    $patterns = [
        '#^/quotes$#' => ['GET' => 'handle_quotes_list', 'POST' => 'handle_quote_create'],
        '#^/quotes/settings$#' => ['GET' => 'handle_quote_settings_get', 'POST' => 'handle_quote_settings_save'],
        '#^/quotes/test-mail$#' => ['POST' => 'handle_quote_test_mail'],
        '#^/quotes/(q_[a-f0-9]{12})$#' => ['GET' => 'handle_quote_get', 'POST' => 'handle_quote_update'],
        '#^/quotes/(q_[a-f0-9]{12})/code$#' => ['POST' => 'handle_quote_new_code'],
        '#^/quotes/(q_[a-f0-9]{12})/send$#' => ['POST' => 'handle_quote_send'],
        '#^/quotes/(q_[a-f0-9]{12})/delete$#' => ['POST' => 'handle_quote_delete'],
        '#^/q/([A-Za-z0-9]{22})$#' => ['GET' => 'handle_quote_view'],
        '#^/q/([A-Za-z0-9]{22})/unlock$#' => ['POST' => 'handle_quote_unlock'],
        '#^/q/([A-Za-z0-9]{22})/accept$#' => ['POST' => 'handle_quote_accept'],
    ];
    foreach ($patterns as $pattern => $handlers) {
        if (preg_match($pattern, $route, $args) === 1) {
            if (!isset($handlers[$method])) {
                fail(405, 'method_not_allowed', 'Bu yöntem desteklenmiyor.', [], ['Allow' => implode(', ', array_keys($handlers))]);
            }
            ($handlers[$method])(...array_slice($args, 1));
        }
    }
    if (preg_match('#^/(quotes|q)(/|$)#', $route) === 1) {
        fail(404, 'not_found', 'Bulunamadı.');
    }

    $routes = [
        '' => ['GET' => fn () => send_json(200, ['name' => 'gokhan.codes içerik API', 'contentVersion' => CONTENT_VERSION])],
        '/content' => ['GET' => 'handle_get_content', 'POST' => 'handle_save_content'],
        '/content/history' => ['GET' => 'handle_history'],
        '/content/restore' => ['POST' => 'handle_restore'],
        '/session' => ['GET' => 'handle_session'],
        '/login' => ['POST' => 'handle_login'],
        '/logout' => ['POST' => 'handle_logout'],
        '/media' => ['POST' => 'handle_upload'],
        '/settings/mail' => ['GET' => 'handle_mail_settings_get', 'POST' => 'handle_mail_settings_save'],
        '/settings/mail/test' => ['POST' => 'handle_mail_settings_test'],
    ];

    if (!isset($routes[$route])) {
        fail(404, 'not_found', 'Bulunamadı.');
    }
    if (!isset($routes[$route][$method])) {
        fail(405, 'method_not_allowed', 'Bu yöntem desteklenmiyor.', [], ['Allow' => implode(', ', array_keys($routes[$route]))]);
    }
    ($routes[$route][$method])();
} catch (HttpError $e) {
    send_json($e->getCode(), ['error' => $e->errorCode, 'message' => $e->getMessage()] + $e->details, $e->headers);
} catch (Throwable $e) {
    error_log('[api] ' . $e);
    send_json(500, ['error' => 'server_error', 'message' => 'Sunucu hatası.']);
}
