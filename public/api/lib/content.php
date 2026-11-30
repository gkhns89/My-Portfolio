<?php
// Site içeriği: okuma (herkese açık), yayınlama, geçmiş ve geri yükleme (yönetici).
declare(strict_types=1);

function content_file(): string
{
    return data_dir() . '/content.json';
}

function history_dir(): string
{
    return data_dir() . '/history';
}

function etag_of(string $raw): string
{
    return '"' . sha1($raw) . '"';
}

/**
 * İstemcinin gönderdiği ETag'den sürüm hash'ini çıkarır. Cloudflare sıkıştırırken etiketi zayıflatır
 * (W/"…"), Apache/LiteSpeed sonuna -gzip ekleyebilir; bu yüzden etiket bire bir değil, içindeki
 * sha1 üzerinden karşılaştırılır.
 */
function etag_hash(string $header): ?string
{
    return preg_match('/[a-f0-9]{40}/i', $header, $m) === 1 ? strtolower($m[0]) : null;
}

function load_schema(): object
{
    $candidates = [
        dirname(__DIR__) . '/content.schema.json',                 // build: api/content.schema.json
        dirname(__DIR__, 3) . '/src/content/content.schema.json',  // yerel geliştirme
    ];
    foreach ($candidates as $file) {
        if (is_file($file)) {
            return json_decode((string) file_get_contents($file), false, 512, JSON_THROW_ON_ERROR);
        }
    }
    throw new RuntimeException('content.schema.json bulunamadı.');
}

function validate_content($data): void
{
    $errors = (new SchemaValidator(load_schema()))->validate($data);
    if ($errors) {
        fail(422, 'invalid_content', 'İçerik şemaya uymuyor.', ['errors' => $errors]);
    }
}

function encode_content($data): string
{
    return json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n";
}

/** İçerik dosyasını kilitli olarak değiştirir; önceki sürüm geçmişe kopyalanır. */
function replace_content(string $json, string $ifMatch = ''): void
{
    $lock = fopen(ensure_dir(data_dir()) . '/content.lock', 'c');
    if ($lock === false) {
        throw new RuntimeException('İçerik kilidi açılamadı.');
    }
    flock($lock, LOCK_EX);
    try {
        $file = content_file();
        $current = is_file($file) ? (string) file_get_contents($file) : null;
        if ($ifMatch !== '' && trim($ifMatch) !== '*' && ($current === null || etag_hash($ifMatch) !== sha1($current))) {
            fail(409, 'conflict', 'İçerik siz düzenlerken değişmiş. Sayfayı yenileyip tekrar deneyin.');
        }
        if ($current !== null) {
            snapshot($current);
        }
        atomic_write($file, $json);
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}

function snapshot(string $raw): void
{
    $dir = ensure_dir(history_dir());
    // Mikrosaniye: aynı saniyedeki yayınlar da doğru sırada listelensin
    $now = microtime(true);
    $name = 'content-' . gmdate('Ymd-His', (int) $now) . '-' . sprintf('%06d', (int) (($now - floor($now)) * 1000000))
        . '-' . bin2hex(random_bytes(3)) . '.json';
    file_put_contents($dir . '/' . $name, $raw, LOCK_EX);

    $files = glob($dir . '/content-*.json') ?: [];
    sort($files);
    foreach (array_slice($files, 0, max(0, count($files) - HISTORY_LIMIT)) as $old) {
        @unlink($old);
    }
}

function handle_get_content(): void
{
    $file = content_file();
    if (!is_file($file)) {
        fail(404, 'not_found', 'Henüz yayınlanmış içerik yok.');
    }
    $raw = (string) file_get_contents($file);
    $etag = etag_of($raw);
    header('ETag: ' . $etag);
    header('Cache-Control: no-cache');
    if (etag_hash((string) ($_SERVER['HTTP_IF_NONE_MATCH'] ?? '')) === sha1($raw)) {
        http_response_code(304);
        exit;
    }
    header('Content-Type: application/json; charset=utf-8');
    echo $raw;
    exit;
}

function handle_save_content(): void
{
    require_admin();
    $data = read_json_body();
    validate_content($data);
    $json = encode_content($data);
    replace_content($json, (string) ($_SERVER['HTTP_IF_MATCH'] ?? ''));
    $etag = etag_of($json);
    send_json(200, ['saved' => true, 'etag' => $etag, 'savedAt' => gmdate('c')], ['ETag' => $etag, 'Cache-Control' => 'no-store']);
}

function handle_history(): void
{
    require_admin(false);
    $items = [];
    foreach (glob(history_dir() . '/content-*.json') ?: [] as $file) {
        $items[] = [
            'id' => basename($file, '.json'),
            'savedAt' => gmdate('c', (int) filemtime($file)),
            'size' => (int) filesize($file),
        ];
    }
    usort($items, fn ($a, $b) => strcmp($b['id'], $a['id']));
    send_json(200, ['items' => $items], ['Cache-Control' => 'no-store']);
}

function handle_restore(): void
{
    require_admin();
    $body = read_json_body();
    $id = ($body instanceof stdClass && isset($body->id) && is_string($body->id)) ? $body->id : '';
    if (preg_match('/^content-\d{8}-\d{6}(-\d{6})?-[a-f0-9]{6}$/', $id) !== 1 || !is_file(history_dir() . '/' . $id . '.json')) {
        fail(404, 'not_found', 'Yedek bulunamadı.');
    }
    $raw = (string) file_get_contents(history_dir() . '/' . $id . '.json');
    try {
        $data = json_decode($raw, false, 64, JSON_THROW_ON_ERROR);
    } catch (JsonException $e) {
        fail(422, 'invalid_content', 'Yedek dosyası bozuk.');
    }
    validate_content($data); // şema o tarihten beri değiştiyse eski yedek reddedilir
    $json = encode_content($data);
    replace_content($json);
    send_json(200, ['restored' => true, 'etag' => etag_of($json)], ['Cache-Control' => 'no-store']);
}
