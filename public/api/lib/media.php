<?php
// Görsel yükleme ve sunma. Dosyalar web kökü dışında (portfolio-data/media) durur,
// böylece yeni build yüklemek onları silmez; /api/media/<ad> üzerinden sunulur.
declare(strict_types=1);

const MEDIA_TYPES = [
    'image/jpeg' => 'jpg',
    'image/png' => 'png',
    'image/webp' => 'webp',
    'image/gif' => 'gif',
];

function media_dir(): string
{
    return data_dir() . '/media';
}

function upload_limit(): int
{
    $limits = [MAX_UPLOAD_BYTES];
    foreach (['upload_max_filesize', 'post_max_size'] as $key) {
        $bytes = ini_bytes((string) ini_get($key));
        if ($bytes > 0) {
            $limits[] = $bytes;
        }
    }
    return min($limits);
}

function handle_upload(): void
{
    require_admin();
    $limitMb = round(upload_limit() / 1048576, 1);

    // post_max_size aşılırsa PHP $_FILES'ı boş bırakır
    if (empty($_FILES) && (int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > upload_limit()) {
        fail(413, 'too_large', "Dosya en fazla {$limitMb} MB olabilir.");
    }
    $file = $_FILES['file'] ?? null;
    if (!is_array($file) || !isset($file['error']) || is_array($file['error'])) {
        fail(400, 'no_file', 'Dosya bulunamadı.');
    }
    if (in_array($file['error'], [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true) || $file['size'] > upload_limit()) {
        fail(413, 'too_large', "Dosya en fazla {$limitMb} MB olabilir.");
    }
    if ($file['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name'])) {
        fail(400, 'upload_failed', 'Yükleme başarısız.');
    }

    // Türü dosya içeriğinden belirle (uzantıya/istemcinin bildirdiğine güvenme).
    // getimagesize çekirdekte var; fileinfo açıksa ikinci bir kontrol olarak kullanılır.
    $info = @getimagesize($file['tmp_name']);
    $mime = is_array($info) ? (string) ($info['mime'] ?? '') : '';
    if ($mime !== '' && function_exists('finfo_open')) {
        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        $detected = $finfo ? finfo_file($finfo, $file['tmp_name']) : false;
        if ($detected !== false && $detected !== $mime) {
            $mime = '';
        }
    }
    if (!isset(MEDIA_TYPES[$mime])) {
        fail(415, 'unsupported_type', 'Yalnızca JPG, PNG, WebP veya GIF görseller yüklenebilir.');
    }

    $name = gmdate('Ymd') . '-' . bin2hex(random_bytes(8)) . '.' . MEDIA_TYPES[$mime];
    $target = ensure_dir(media_dir()) . '/' . $name;
    if (!move_uploaded_file($file['tmp_name'], $target)) {
        fail(500, 'store_failed', 'Dosya kaydedilemedi.');
    }
    send_json(201, ['url' => '/api/media/' . $name], ['Cache-Control' => 'no-store']);
}

function handle_media(string $name): void
{
    // Yalnızca bizim ürettiğimiz adlar: klasör dışına çıkmayı (../) imkânsız kılar
    if (preg_match('/^\d{8}-[a-f0-9]{16}\.(jpg|png|webp|gif)$/', $name, $m) !== 1) {
        fail(404, 'not_found', 'Dosya bulunamadı.');
    }
    $path = media_dir() . '/' . $name;
    if (!is_file($path)) {
        fail(404, 'not_found', 'Dosya bulunamadı.');
    }
    header('Content-Type: ' . array_search($m[1], MEDIA_TYPES, true));
    header('Content-Length: ' . filesize($path));
    header('Cache-Control: public, max-age=31536000, immutable');
    header("Content-Security-Policy: default-src 'none'");
    readfile($path);
    exit;
}
