<?php
// Ortak ayarlar ve yardımcılar.
// Veri klasörü web kökünün DIŞINDADIR: public_html/api/lib → ../../../portfolio-data
// (yerelde depo kökündeki portfolio-data/). PORTFOLIO_DATA_DIR ortam değişkeniyle değiştirilebilir.
declare(strict_types=1);

const CONTENT_VERSION = 1;
const MAX_JSON_BYTES = 1048576;      // 1 MB
const MAX_UPLOAD_BYTES = 5242880;    // 5 MB
const HISTORY_LIMIT = 30;            // saklanan içerik yedeği sayısı
const SESSION_IDLE_SECONDS = 7200;   // 2 saat hareketsizlikte oturum düşer

ini_set('display_errors', '0');
error_reporting(E_ALL);

final class HttpError extends RuntimeException
{
    public string $errorCode;
    public array $details;
    public array $headers;

    public function __construct(int $status, string $errorCode, string $message, array $details = [], array $headers = [])
    {
        parent::__construct($message, $status);
        $this->errorCode = $errorCode;
        $this->details = $details;
        $this->headers = $headers;
    }
}

/** @return never */
function fail(int $status, string $errorCode, string $message, array $details = [], array $headers = []): void
{
    throw new HttpError($status, $errorCode, $message, $details, $headers);
}

function data_dir(): string
{
    $env = getenv('PORTFOLIO_DATA_DIR');
    $dir = ($env !== false && $env !== '') ? $env : dirname(__DIR__, 3) . '/portfolio-data';
    return rtrim($dir, '/\\');
}

function ensure_dir(string $path): string
{
    if (!is_dir($path) && !mkdir($path, 0750, true) && !is_dir($path)) {
        throw new RuntimeException('Klasör oluşturulamadı: ' . $path);
    }
    return $path;
}

function config(): array
{
    static $config = null;
    if ($config === null) {
        $file = data_dir() . '/config.php';
        $loaded = is_file($file) ? require $file : [];
        $config = is_array($loaded) ? $loaded : [];
    }
    return $config;
}

/** @return never */
function send_json(int $status, $data, array $headers = []): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    foreach ($headers as $name => $value) {
        header($name . ': ' . $value);
    }
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function send_security_headers(): void
{
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: DENY');
    header('Referrer-Policy: same-origin');
    header('X-Robots-Tag: noindex, nofollow');
}

/** İstek gövdesini JSON olarak okur; nesneler stdClass olarak döner ({} ile [] ayrımı korunur). */
function read_json_body()
{
    $type = $_SERVER['CONTENT_TYPE'] ?? $_SERVER['HTTP_CONTENT_TYPE'] ?? '';
    if (stripos($type, 'application/json') !== 0) {
        fail(415, 'unsupported_media_type', 'İstek gövdesi JSON olmalı.');
    }
    $raw = file_get_contents('php://input', false, null, 0, MAX_JSON_BYTES + 1);
    if ($raw === false || strlen($raw) > MAX_JSON_BYTES) {
        fail(413, 'too_large', 'İçerik çok büyük.');
    }
    try {
        return json_decode($raw, false, 64, JSON_THROW_ON_ERROR);
    } catch (JsonException $e) {
        fail(400, 'invalid_json', 'Geçersiz JSON.');
    }
}

/** Dosyayı yarım yazılmış hâlde bırakmamak için geçici dosyaya yazıp yeniden adlandırır. */
function atomic_write(string $file, string $contents): void
{
    ensure_dir(dirname($file));
    $tmp = $file . '.tmp-' . bin2hex(random_bytes(4));
    if (file_put_contents($tmp, $contents, LOCK_EX) === false || !rename($tmp, $file)) {
        @unlink($tmp);
        throw new RuntimeException('Dosya yazılamadı: ' . $file);
    }
}

function ini_bytes(string $value): int
{
    $value = trim($value);
    $number = (int) $value;
    switch (strtolower(substr($value, -1))) {
        case 'g': return $number * 1073741824;
        case 'm': return $number * 1048576;
        case 'k': return $number * 1024;
        default: return $number;
    }
}
