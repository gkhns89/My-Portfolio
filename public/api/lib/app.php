<?php
// API yönlendiricisi (index.php sürüm kontrolünden sonra yükler).
declare(strict_types=1);


require __DIR__ . '/bootstrap.php';
require __DIR__ . '/SchemaValidator.php';
require __DIR__ . '/auth.php';
require __DIR__ . '/content.php';
require __DIR__ . '/media.php';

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

    $routes = [
        '' => ['GET' => fn () => send_json(200, ['name' => 'gokhan.codes içerik API', 'contentVersion' => CONTENT_VERSION])],
        '/content' => ['GET' => 'handle_get_content', 'POST' => 'handle_save_content'],
        '/content/history' => ['GET' => 'handle_history'],
        '/content/restore' => ['POST' => 'handle_restore'],
        '/session' => ['GET' => 'handle_session'],
        '/login' => ['POST' => 'handle_login'],
        '/logout' => ['POST' => 'handle_logout'],
        '/media' => ['POST' => 'handle_upload'],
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
