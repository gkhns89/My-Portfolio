<?php
// gokhan.codes içerik API'si (Natro / LiteSpeed). Tüm /api/* istekleri buraya yönlenir
// (.htaccess; yerelde `php -S` yönlendirici olarak).
//
//   GET  /api/content           yayınlanmış içerik (herkese açık, ETag'li)
//   POST /api/content           içeriği yayınla            [yönetici + CSRF]
//   GET  /api/content/history   yedek listesi              [yönetici]
//   POST /api/content/restore   yedeği geri yükle {id}     [yönetici + CSRF]
//   GET  /api/session           oturum durumu
//   POST /api/login             {password}
//   POST /api/logout                                       [yönetici + CSRF]
//   POST /api/media             görsel yükle (file)        [yönetici + CSRF]
//   GET  /api/media/<ad>        yüklenen görsel
// Bu dosya bilerek eski PHP sözdizimiyle yazıldı: sunucu PHP 8'den eskiyse anlaşılır bir hata verir.
if (PHP_VERSION_ID < 80000) {
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(array(
        'error' => 'php_version',
        'message' => 'API PHP 8.0 veya üstü gerektirir (sunucu: ' . PHP_VERSION . '). cPanel > MultiPHP Yöneticisi üzerinden sürümü yükseltin.',
    ), JSON_UNESCAPED_UNICODE);
    exit;
}

require __DIR__ . '/lib/app.php';
