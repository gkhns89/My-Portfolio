<?php
// Teklif sistemi: panelden oluşturulan teklifler, gizli link + erişim kodu ile müşteriye gösterilir.
//
// Saklama: portfolio-data/quotes/<id>.json (web kökü dışında). Dosya yapısı:
//   id, token (gizli link), number, codeHash, codeVersion, createdAt, updatedAt,
//   data (panelde düzenlenen alanlar — quote.schema.json), tracking, acceptance, notified
//
// Kurallar:
//   - Erişim kodu yalnız hash olarak saklanır; düz hali oluşturulduğunda/yenilendiğinde bir kez döner.
//   - Taslak/iptal teklif dışarıya "bulunamadı" görünür.
//   - Süresi dolan teklifin içeriği gösterilmez (kabul edilmişse gösterilir).
//   - Kabul edilen teklif kilitlenir; kabul anındaki içerik acceptance.snapshot'ta saklanır.
declare(strict_types=1);

const QUOTE_UNLOCK_WINDOW_SECONDS = 900;
const QUOTE_UNLOCK_MAX_PER_CLIENT = 5;  // aynı teklif + aynı istemci
const QUOTE_UNLOCK_MAX_PER_QUOTE = 20;  // aynı teklif, tüm istemciler (dağıtık denemeye karşı)
const QUOTE_ACCESS_TTL_SECONDS = 43200; // kod girildikten sonra 12 saat
const QUOTE_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // 0/O, 1/I/L yok

// ------------------------------------------------------------------ saklama

function quotes_dir(): string
{
    return ensure_dir(data_dir() . '/quotes');
}

function quote_file(string $id): string
{
    return quotes_dir() . '/' . $id . '.json';
}

function read_quote(string $id): ?object
{
    $file = quote_file($id);
    if (preg_match('/^q_[a-f0-9]{12}$/', $id) !== 1 || !is_file($file)) {
        return null;
    }
    return json_decode((string) file_get_contents($file), false, 512, JSON_THROW_ON_ERROR);
}

function write_quote(object $quote): void
{
    atomic_write(quote_file($quote->id), json_encode($quote, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n");
}

/** Bir teklif dosyası üzerinde kilitli oku-değiştir-yaz. */
function update_quote(string $id, callable $fn)
{
    $lock = fopen(quotes_dir() . '/.lock', 'c');
    flock($lock, LOCK_EX);
    try {
        $quote = read_quote($id);
        if ($quote === null) {
            fail(404, 'not_found', 'Teklif bulunamadı.');
        }
        $result = $fn($quote);
        write_quote($quote);
        return $result;
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}

/**
 * Sıradaki teklif numarası (GC-2026-001). Kalıcı sayaç: silinen bir teklifin numarası
 * (müşteriye gitmiş olabilir) yeniden verilmez; sayım değil en büyük numara esas alınır.
 */
function next_quote_number(string $prefix, string $year): string
{
    $series = ($prefix !== '' ? $prefix : 'GC') . '-' . $year;
    $lock = fopen(quotes_dir() . '/.lock', 'c');
    flock($lock, LOCK_EX);
    try {
        $file = quotes_dir() . '/.counter.json';
        $counters = is_file($file) ? (json_decode((string) file_get_contents($file), true) ?: []) : [];
        $last = (int) ($counters[$series] ?? 0);
        foreach (all_quotes() as $quote) {
            if (preg_match('/^' . preg_quote($series, '/') . '-(\d+)$/', (string) ($quote->number ?? ''), $m)) {
                $last = max($last, (int) $m[1]);
            }
        }
        $counters[$series] = $last + 1;
        atomic_write($file, json_encode($counters, JSON_PRETTY_PRINT) . "\n");
        return sprintf('%s-%03d', $series, $last + 1);
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}

/** @return object[] */
function all_quotes(): array
{
    $quotes = [];
    foreach (glob(quotes_dir() . '/q_*.json') ?: [] as $file) {
        $quote = json_decode((string) file_get_contents($file), false);
        if (is_object($quote)) {
            $quotes[] = $quote;
        }
    }
    usort($quotes, fn ($a, $b) => strcmp($b->createdAt, $a->createdAt));
    return $quotes;
}

function find_quote_by_token(string $token): ?object
{
    foreach (all_quotes() as $quote) {
        if (is_string($quote->token ?? null) && hash_equals($quote->token, $token)) {
            return $quote;
        }
    }
    return null;
}

// ------------------------------------------------------------------ yardımcılar

function istanbul_today(): string
{
    return (new DateTimeImmutable('now', new DateTimeZone('Europe/Istanbul')))->format('Y-m-d');
}

function now_iso(): string
{
    return gmdate('c');
}

/** E-postalarda okunur saat: "1.12.2026 02:28" (İstanbul). */
function istanbul_time(): string
{
    return (new DateTimeImmutable('now', new DateTimeZone('Europe/Istanbul')))->format('j.m.Y H:i');
}

function quote_expired(object $quote): bool
{
    return ($quote->data->validUntil ?? '') < istanbul_today();
}

function generate_quote_code(): string
{
    $chars = '';
    for ($i = 0; $i < 12; $i++) {
        $chars .= QUOTE_CODE_ALPHABET[random_int(0, strlen(QUOTE_CODE_ALPHABET) - 1)];
    }
    return implode('-', str_split($chars, 4)); // ör. K7MQ-9XPA-3RTW
}

function normalize_quote_code(string $code): string
{
    return strtoupper((string) preg_replace('/[^A-Za-z0-9]/', '', $code));
}

function quote_secret(): string
{
    $file = ensure_dir(data_dir()) . '/secret.key';
    if (!is_file($file)) {
        $handle = fopen($file, 'c+');
        flock($handle, LOCK_EX);
        if (filesize($file) === 0) {
            fwrite($handle, bin2hex(random_bytes(32)));
        }
        flock($handle, LOCK_UN);
        fclose($handle);
        clearstatcache(true, $file);
    }
    return trim((string) file_get_contents($file));
}

function b64url(string $raw): string
{
    return rtrim(strtr(base64_encode($raw), '+/', '-_'), '=');
}

/** Kod girildikten sonra verilen erişim anahtarı (imzalı, süreli, kod yenilenince geçersiz). */
function quote_access_token(object $quote): string
{
    $payload = b64url(json_encode(['t' => $quote->token, 'v' => $quote->codeVersion, 'e' => time() + QUOTE_ACCESS_TTL_SECONDS]));
    return $payload . '.' . b64url(hash_hmac('sha256', $payload, quote_secret(), true));
}

function verify_quote_access(object $quote): void
{
    $header = (string) ($_SERVER['HTTP_X_QUOTE_ACCESS'] ?? '');
    $parts = explode('.', $header);
    if (count($parts) === 2 && hash_equals(b64url(hash_hmac('sha256', $parts[0], quote_secret(), true)), $parts[1])) {
        $data = json_decode((string) base64_decode(strtr($parts[0], '-_', '+/')), true);
        if (is_array($data) && ($data['t'] ?? null) === $quote->token && ($data['v'] ?? null) === $quote->codeVersion && ($data['e'] ?? 0) > time()) {
            return;
        }
    }
    fail(401, 'code_required', 'Erişim kodu gerekiyor.');
}

function quote_settings(): object
{
    $file = data_dir() . '/quote-settings.json';
    if (is_file($file)) {
        return json_decode((string) file_get_contents($file), false, 512, JSON_THROW_ON_ERROR);
    }
    return load_schema_file('quote-defaults.json', 'src/quotes/quote-defaults.json');
}

function validate_with(string $schemaName, string $srcPath, $data): void
{
    $errors = (new SchemaValidator(load_schema_file($schemaName, $srcPath)))->validate($data);
    if ($errors) {
        fail(422, 'invalid_content', 'Bilgiler eksik ya da hatalı.', ['errors' => $errors]);
    }
}

function clone_object($value)
{
    return json_decode(json_encode($value), false);
}

/** Müşteriye giden görünüm: iç not ve sunucu alanları yok. */
function quote_public_view(object $quote): array
{
    $data = clone_object($quote->data);
    unset($data->internalNote);
    $acceptance = $quote->acceptance ?? null;
    return [
        'number' => $quote->number,
        'data' => $acceptance ? $acceptance->snapshot : $data,
        'acceptance' => $acceptance ? [
            'acceptedAt' => $acceptance->acceptedAt,
            'name' => $acceptance->name,
            'packageId' => $acceptance->packageId,
        ] : null,
        'expired' => quote_expired($quote),
    ];
}

function quote_summary(object $quote): array
{
    $acceptance = $quote->acceptance ?? null;
    return [
        'id' => $quote->id,
        'number' => $quote->number,
        'token' => $quote->token,
        'title' => $quote->data->title,
        'clientName' => $quote->data->client->name,
        'status' => $quote->data->status,
        'validUntil' => $quote->data->validUntil,
        'expired' => quote_expired($quote),
        'createdAt' => $quote->createdAt,
        'updatedAt' => $quote->updatedAt,
        'tracking' => $quote->tracking,
        'acceptance' => $acceptance ? ['acceptedAt' => $acceptance->acceptedAt, 'name' => $acceptance->name, 'packageId' => $acceptance->packageId] : null,
    ];
}

/** Panel görünümü: kod hash'i hariç her şey. */
function quote_admin_view(object $quote): array
{
    $view = (array) clone_object($quote);
    unset($view['codeHash'], $view['codeVersion']);
    $view['expired'] = quote_expired($quote);
    return $view;
}

function record_view(object $quote): bool
{
    $first = (int) ($quote->tracking->views ?? 0) === 0;
    $now = now_iso();
    $quote->tracking->views = (int) ($quote->tracking->views ?? 0) + 1;
    $quote->tracking->firstViewAt = $quote->tracking->firstViewAt ?? $now;
    $quote->tracking->lastViewAt = $now;
    return $first;
}

// ------------------------------------------------------------------ e-posta

/**
 * Bildirim e-postası gönderir (lib/mailer.php).
 * @throws RuntimeException gönderilemezse (nedeniyle)
 */
function deliver_quote_mail(string $subject, string $body): void
{
    $settings = quote_settings();
    $to = (string) ($settings->notifyEmail ?? '');
    if ($to === '') {
        throw new RuntimeException('Bildirim e-postası adresi boş.');
    }
    deliver_mail(sender_address((string) ($settings->mailFrom ?? '')), $to, $subject, $body);
}

/** Müşteri işlemlerinde kullanılır: e-posta hatası teklifin açılmasını/kabulünü asla bozmaz. */
function send_quote_mail(string $subject, string $body): bool
{
    if ((string) (quote_settings()->notifyEmail ?? '') === '') {
        return false;
    }
    try {
        deliver_quote_mail($subject, $body);
        return true;
    } catch (Throwable $e) {
        error_log('[api] teklif bildirimi gönderilemedi: ' . $e->getMessage());
        return false;
    }
}

/** Bildirim e-postalarındaki "Panelde aç" linki. */
function quote_admin_link(object $quote): string
{
    $host = $_SERVER['HTTP_HOST'] ?? 'gokhan.codes';
    return 'https://' . $host . '/admin/teklifler/' . $quote->id;
}

function quote_link(object $quote): string
{
    $host = $_SERVER['HTTP_HOST'] ?? 'gokhan.codes';
    return 'https://' . $host . '/teklif/' . $quote->token;
}

// ------------------------------------------------------------------ panel (yönetici)

function handle_quotes_list(): void
{
    require_admin(false);
    send_json(200, ['items' => array_map('quote_summary', all_quotes())], ['Cache-Control' => 'no-store']);
}

function handle_quote_create(): void
{
    require_admin();
    $settings = quote_settings();
    $today = istanbul_today();
    $validUntil = (new DateTimeImmutable($today))->modify('+' . (int) ($settings->validityDays ?? 15) . ' days')->format('Y-m-d');

    $data = (object) [
        'status' => 'taslak',
        'title' => 'Yeni teklif',
        'client' => (object) ['name' => 'Müşteri adı'],
        'date' => $today,
        'validUntil' => $validUntil,
        'currency' => $settings->currency ?? 'TRY',
        'vatNote' => $settings->vatNote ?? '',
        'intro' => '',
        'packagesAreAlternatives' => false,
        'packages' => [(object) ['id' => 'paket-1', 'name' => 'Paket', 'kind' => 'tek-seferlik', 'price' => 0, 'description' => '', 'sections' => []]],
        'extras' => [],
        'timeline' => (object) ['intro' => '', 'steps' => [], 'total' => ''],
        'payment' => $settings->payment ?? [],
        'warranty' => $settings->warranty ?? [],
        'warrantyNote' => $settings->warrantyNote ?? '',
        'terms' => $settings->terms ?? [],
        'whyUs' => $settings->whyUs ?? [],
        'provider' => $settings->provider ?? new stdClass(),
        'internalNote' => '',
    ];

    $code = generate_quote_code();
    $year = substr($today, 0, 4);
    $quote = (object) [
        'id' => 'q_' . bin2hex(random_bytes(6)),
        'token' => random_token(22),
        'number' => next_quote_number((string) ($settings->numberPrefix ?? 'GC'), $year),
        'codeHash' => password_hash(normalize_quote_code($code), PASSWORD_DEFAULT),
        'codeVersion' => 1,
        'createdAt' => now_iso(),
        'updatedAt' => now_iso(),
        'data' => $data,
        'tracking' => (object) ['views' => 0, 'firstViewAt' => null, 'lastViewAt' => null],
        'acceptance' => null,
        'notified' => (object) ['firstView' => false],
    ];
    write_quote($quote);
    send_json(201, ['quote' => quote_admin_view($quote), 'code' => $code], ['Cache-Control' => 'no-store']);
}

function handle_quote_get(string $id): void
{
    require_admin(false);
    $quote = read_quote($id);
    if ($quote === null) {
        fail(404, 'not_found', 'Teklif bulunamadı.');
    }
    send_json(200, ['quote' => quote_admin_view($quote)], ['Cache-Control' => 'no-store']);
}

function handle_quote_update(string $id): void
{
    require_admin();
    $data = read_json_body();
    validate_with('quote.schema.json', 'src/quotes/quote.schema.json', $data);
    $quote = update_quote($id, function (object $quote) use ($data) {
        if (($quote->acceptance ?? null) !== null) {
            fail(409, 'locked', 'Kabul edilmiş teklif değiştirilemez.');
        }
        $quote->data = $data;
        $quote->updatedAt = now_iso();
        return $quote;
    });
    send_json(200, ['quote' => quote_admin_view($quote)], ['Cache-Control' => 'no-store']);
}

/**
 * Teklifi müşteriye e-postayla gönderir: { to, code? | newCode? }
 * - code: panelde görünen mevcut kod (hash ile doğrulanır) e-postaya eklenir
 * - newCode: yeni kod üretilir; yalnız e-posta GİDERSE kaydedilir (eski kod o zaman geçersiz olur)
 * - ikisi de yoksa yalnız link gider (kod ayrı kanaldan iletilir)
 */
function handle_quote_send(string $id): void
{
    require_admin();
    $body = read_json_body();
    $to = ($body instanceof stdClass && isset($body->to) && is_string($body->to)) ? trim($body->to) : '';
    $code = ($body instanceof stdClass && isset($body->code) && is_string($body->code)) ? $body->code : '';
    $newCode = ($body instanceof stdClass && ($body->newCode ?? false) === true);

    $quote = read_quote($id);
    if ($quote === null) {
        fail(404, 'not_found', 'Teklif bulunamadı.');
    }
    if (!filter_var($to, FILTER_VALIDATE_EMAIL) || preg_match('/[\r\n]/', $to)) {
        fail(422, 'invalid_recipient', 'Geçerli bir alıcı e-posta adresi girin.');
    }
    if (($quote->data->status ?? '') !== 'yayinda') {
        fail(422, 'not_published', 'Önce teklifin durumunu “Yayında” yapıp kaydedin.');
    }
    if (($quote->acceptance ?? null) !== null) {
        fail(422, 'already_accepted', 'Bu teklif zaten kabul edildi.');
    }
    if (quote_expired($quote)) {
        fail(422, 'expired', 'Teklifin geçerlilik tarihi geçmiş; tarihi güncelleyip kaydedin.');
    }
    if ($newCode) {
        $code = generate_quote_code();
    } elseif ($code !== '' && !password_verify(normalize_quote_code($code), $quote->codeHash)) {
        fail(422, 'invalid_code', 'Bu kod artık geçerli değil (yenilenmiş olabilir). Yeni kodla gönderin.');
    }

    $data = $quote->data;
    $provider = $data->provider ?? new stdClass();
    $greeting = trim((string) ($data->client->contactName ?? '')) ?: $data->client->name;
    $validUntil = implode('.', array_reverse(explode('-', $data->validUntil)));
    $lines = [
        "Merhaba {$greeting},",
        '',
        "{$data->client->name} için hazırladığım “{$data->title}” fiyat teklifini aşağıdaki bağlantıdan inceleyebilirsiniz.",
        '',
        'Teklif: ' . quote_link($quote),
        $code !== '' ? 'Erişim kodu: ' . $code : 'Erişim kodunu ayrıca ileteceğim.',
        "Geçerlilik: {$validUntil} tarihine kadar",
        '',
        'Teklifi sayfanın sonundan onaylayabilir, “PDF olarak indir” ile kaydedebilirsiniz. Sorularınız için bu e-postayı yanıtlamanız yeterli.',
        '',
        'Saygılarımla,',
        (string) ($provider->name ?? 'G.Codes'),
        implode(' · ', array_filter([(string) ($provider->email ?? ''), (string) ($provider->phone ?? ''), preg_replace('#^https?://#', '', (string) ($provider->web ?? ''))])),
    ];
    $replyTo = (string) ($provider->email ?? '') ?: (string) (quote_settings()->notifyEmail ?? '');

    try {
        deliver_mail(sender_address(), $to, "{$data->title} — fiyat teklifi ({$quote->number})", implode("\n", $lines) . "\n", $replyTo);
    } catch (Throwable $e) {
        error_log('[api] teklif gönderilemedi: ' . $e->getMessage());
        fail(422, 'mail_failed', 'E-posta gönderilemedi: ' . $e->getMessage());
    }

    $quote = update_quote($id, function (object $q) use ($to, $code, $newCode) {
        if ($newCode) {
            $q->codeHash = password_hash(normalize_quote_code($code), PASSWORD_DEFAULT);
            $q->codeVersion = (int) $q->codeVersion + 1;
        }
        $sent = array_slice((array) ($q->sent ?? []), -49);
        $sent[] = (object) ['at' => now_iso(), 'to' => $to, 'withCode' => $code !== ''];
        $q->sent = $sent;
        $q->updatedAt = now_iso();
        return $q;
    });
    send_json(200, ['quote' => quote_admin_view($quote), 'code' => $newCode ? $code : null], ['Cache-Control' => 'no-store']);
}

function handle_quote_new_code(string $id): void
{
    require_admin();
    $code = generate_quote_code();
    update_quote($id, function (object $quote) use ($code) {
        $quote->codeHash = password_hash(normalize_quote_code($code), PASSWORD_DEFAULT);
        $quote->codeVersion = (int) $quote->codeVersion + 1; // eski erişimler geçersiz
        $quote->updatedAt = now_iso();
    });
    send_json(200, ['code' => $code], ['Cache-Control' => 'no-store']);
}

function handle_quote_delete(string $id): void
{
    require_admin();
    if (read_quote($id) === null) {
        fail(404, 'not_found', 'Teklif bulunamadı.');
    }
    @unlink(quote_file($id));
    send_json(200, ['deleted' => true]);
}

function handle_quote_settings_get(): void
{
    require_admin(false);
    send_json(200, ['settings' => quote_settings()], ['Cache-Control' => 'no-store']);
}

function handle_quote_settings_save(): void
{
    require_admin();
    $settings = read_json_body();
    validate_with('quote-settings.schema.json', 'src/quotes/quote-settings.schema.json', $settings);
    atomic_write(data_dir() . '/quote-settings.json', json_encode($settings, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n");
    send_json(200, ['settings' => $settings], ['Cache-Control' => 'no-store']);
}

function handle_quote_test_mail(): void
{
    require_admin();
    if ((string) (quote_settings()->notifyEmail ?? '') === '') {
        fail(422, 'no_recipient', 'Önce bildirim e-postası adresini kaydedin.');
    }
    try {
        deliver_quote_mail('G.Codes teklif bildirimi — deneme', "Bu bir deneme e-postasıdır. Teklif bildirimleri bu adrese gelecek.\n");
    } catch (Throwable $e) {
        // Yalnız yöneticiye: nedeni göster (şifre mesajlarda yer almaz)
        error_log('[api] deneme e-postası: ' . $e->getMessage());
        fail(422, 'mail_failed', 'E-posta gönderilemedi: ' . $e->getMessage());
    }
    send_json(200, ['sent' => true]);
}

// ------------------------------------------------------------------ müşteri (herkese açık)

/** Yayındaki teklifi bulur; taslak/iptal/olmayan teklif aynı genel yanıtı verir. */
function public_quote(string $token): object
{
    $quote = find_quote_by_token($token);
    if ($quote === null || ($quote->data->status ?? '') !== 'yayinda') {
        fail(404, 'not_found', 'Teklif bulunamadı. Linki kontrol edin.');
    }
    if (quote_expired($quote) && ($quote->acceptance ?? null) === null) {
        fail(410, 'expired', 'Bu teklifin geçerlilik süresi doldu. Güncel teklif için iletişime geçin.');
    }
    return $quote;
}

function notify_first_view(object $quote): void
{
    if (!($quote->notified->firstView ?? false)) {
        $quote->notified->firstView = true;
        send_quote_mail(
            "Teklif açıldı: {$quote->number} — {$quote->data->client->name}",
            "{$quote->data->client->name} için hazırladığınız \"{$quote->data->title}\" teklifi ilk kez görüntülendi.\n\nTeklif: {$quote->number}\nZaman: " . istanbul_time() . "\n\nPanelde aç: " . quote_admin_link($quote) . "\n"
        );
    }
}

function handle_quote_unlock(string $token): void
{
    $quote = public_quote($token);
    $body = read_json_body();
    $code = ($body instanceof stdClass && isset($body->code) && is_string($body->code)) ? normalize_quote_code($body->code) : '';
    $quoteKey = hash('sha256', $quote->token);
    $clientKey = hash('sha256', $quote->token . '|' . client_ip());

    $blocked = with_attempts('quote-attempts.json', QUOTE_UNLOCK_WINDOW_SECONDS, function (array &$list) use ($quoteKey, $clientKey) {
        $mine = count(array_filter($list, fn ($a) => ($a['c'] ?? '') === $clientKey));
        $forQuote = count(array_filter($list, fn ($a) => ($a['q'] ?? '') === $quoteKey));
        return $mine >= QUOTE_UNLOCK_MAX_PER_CLIENT || $forQuote >= QUOTE_UNLOCK_MAX_PER_QUOTE;
    });
    if ($blocked) {
        fail(429, 'too_many_attempts', 'Çok fazla hatalı deneme. 15 dakika sonra tekrar deneyin.', [], ['Retry-After' => (string) QUOTE_UNLOCK_WINDOW_SECONDS]);
    }
    if ($code === '' || !password_verify($code, $quote->codeHash)) {
        with_attempts('quote-attempts.json', QUOTE_UNLOCK_WINDOW_SECONDS, function (array &$list, int $now) use ($quoteKey, $clientKey) {
            $list[] = ['q' => $quoteKey, 'c' => $clientKey, 't' => $now];
        });
        usleep(300000);
        fail(401, 'invalid_code', 'Erişim kodu hatalı.');
    }
    with_attempts('quote-attempts.json', QUOTE_UNLOCK_WINDOW_SECONDS, function (array &$list) use ($clientKey) {
        $list = array_values(array_filter($list, fn ($a) => ($a['c'] ?? '') !== $clientKey));
    });

    $quote = update_quote($quote->id, function (object $q) {
        record_view($q);
        notify_first_view($q);
        return $q;
    });
    send_json(200, ['access' => quote_access_token($quote), 'quote' => quote_public_view($quote)], ['Cache-Control' => 'no-store']);
}

function handle_quote_view(string $token): void
{
    $quote = public_quote($token);
    verify_quote_access($quote);
    $quote = update_quote($quote->id, function (object $q) {
        record_view($q);
        notify_first_view($q);
        return $q;
    });
    send_json(200, ['quote' => quote_public_view($quote)], ['Cache-Control' => 'no-store']);
}

function handle_quote_accept(string $token): void
{
    $quote = public_quote($token);
    verify_quote_access($quote); // süresi dolmuş ve kabul edilmemiş teklif public_quote'ta reddedilir
    $body = read_json_body();
    $name = ($body instanceof stdClass && isset($body->name) && is_string($body->name)) ? trim($body->name) : '';
    $packageId = ($body instanceof stdClass && isset($body->packageId) && is_string($body->packageId)) ? $body->packageId : null;
    $confirmed = ($body instanceof stdClass && ($body->confirm ?? false) === true);

    $length = function_exists('mb_strlen') ? mb_strlen($name, 'UTF-8') : strlen($name);
    if ($length < 2 || $length > 120) {
        fail(422, 'invalid_name', 'Adınızı ve soyadınızı yazın.');
    }
    if (!$confirmed) {
        fail(422, 'not_confirmed', 'Teklifi okuyup kabul ettiğinizi onaylayın.');
    }
    $packageIds = array_map(fn ($p) => $p->id, $quote->data->packages);
    if ($quote->data->packagesAreAlternatives ?? false) {
        if ($packageId === null || !in_array($packageId, $packageIds, true)) {
            fail(422, 'package_required', 'Kabul ettiğiniz paketi seçin.');
        }
    } else {
        $packageId = null;
    }

    $quote = update_quote($quote->id, function (object $q) use ($name, $packageId) {
        if (($q->acceptance ?? null) !== null) {
            fail(409, 'already_accepted', 'Bu teklif zaten kabul edildi.');
        }
        $snapshot = clone_object($q->data);
        unset($snapshot->internalNote);
        $q->acceptance = (object) [
            'acceptedAt' => now_iso(),
            'name' => $name,
            'packageId' => $packageId,
            'ipHash' => hash('sha256', client_ip()),
            'snapshot' => $snapshot,
        ];
        return $q;
    });

    $packageName = '';
    foreach ($quote->data->packages as $p) {
        if ($p->id === $packageId) {
            $packageName = "\nSeçilen paket: {$p->name}";
        }
    }
    send_quote_mail(
        "Teklif kabul edildi: {$quote->number} — {$quote->data->client->name}",
        "\"{$quote->data->title}\" teklifi kabul edildi.\n\nKabul eden: {$name}{$packageName}\nZaman: " . istanbul_time() . "\nTeklif: {$quote->number}\n\nPanelde aç: " . quote_admin_link($quote) . "\n"
    );
    send_json(200, ['quote' => quote_public_view($quote)], ['Cache-Control' => 'no-store']);
}
