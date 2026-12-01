<?php
// Blog: panelden yönetilen yazılar, herkese açık okuma, paylaşım önizlemeli sayfa ve site haritası.
//
// Veri: portfolio-data/posts/p_<12hex>.json  { id, createdAt, updatedAt, publishedAt, data }
// data = src/blog/post.schema.json (TR zorunlu, EN isteğe bağlı; metin Markdown).
//
// /blog ve /blog/<slug> istekleri kök .htaccess ile buraya gelir: index.html'e yazının başlığı,
// özeti ve kapak görseli (og/twitter) eklenir — WhatsApp/LinkedIn önizlemesi ve arama motorları
// için. Sayfanın kendisini React çizer. /sitemap.xml yayındaki yazılarla üretilir.
declare(strict_types=1);

const POST_ID_PATTERN = '/^p_[a-f0-9]{12}$/';
const POST_SLUG_PATTERN = '/^[a-z0-9]+(-[a-z0-9]+)*$/';
const SITE_FALLBACK_ORIGIN = 'https://gokhan.codes';

// ------------------------------------------------------------------ depolama

function posts_dir(): string
{
    return ensure_dir(data_dir() . '/posts');
}

function post_file(string $id): string
{
    return posts_dir() . '/' . $id . '.json';
}

function read_post(string $id): ?object
{
    if (preg_match(POST_ID_PATTERN, $id) !== 1 || !is_file(post_file($id))) {
        return null;
    }
    $post = json_decode((string) file_get_contents(post_file($id)));
    return $post instanceof stdClass ? $post : null;
}

function write_post(object $post): void
{
    atomic_write(post_file($post->id), json_encode($post, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n");
}

/** Yazılar: tarih (yeni → eski), aynı gündekiler oluşturulma sırasına göre. @return object[] */
function all_posts(): array
{
    $posts = [];
    foreach (glob(posts_dir() . '/p_*.json') ?: [] as $file) {
        $post = json_decode((string) file_get_contents($file));
        if ($post instanceof stdClass && isset($post->data)) {
            $posts[] = $post;
        }
    }
    usort($posts, fn ($a, $b) => [$b->data->date, $b->createdAt] <=> [$a->data->date, $a->createdAt]);
    return $posts;
}

/** Kilitli oku-değiştir-yaz (slug benzersizliği yarışsız kontrol edilsin). */
function with_posts_lock(callable $fn)
{
    $lock = fopen(posts_dir() . '/.lock', 'c');
    flock($lock, LOCK_EX);
    try {
        return $fn();
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}

function published_posts(): array
{
    return array_values(array_filter(all_posts(), fn ($p) => ($p->data->status ?? '') === 'yayinda'));
}

function find_published_post(string $slug): ?object
{
    foreach (published_posts() as $post) {
        if ($post->data->slug === $slug) {
            return $post;
        }
    }
    return null;
}

// ------------------------------------------------------------------ yardımcılar

function text_of(?object $map, string $locale): string
{
    return trim((string) ($map->{$locale} ?? ''));
}

/** Yazının okunabildiği diller: TR her zaman; EN başlık ve metin doluysa. */
function post_languages(object $data): array
{
    return text_of($data->title, 'en') !== '' && text_of($data->body, 'en') !== '' ? ['tr', 'en'] : ['tr'];
}

function reading_minutes(string $markdown): int
{
    $plain = preg_replace('/[#>*_`\[\]()!-]+/u', ' ', $markdown) ?? '';
    $words = preg_split('/\s+/u', trim($plain), -1, PREG_SPLIT_NO_EMPTY) ?: [];
    return max(1, (int) round(count($words) / 200));
}

/** Türkçe başlıktan adres: "Gümrük.io'yu nasıl kurduk?" → "gumruk-io-yu-nasil-kurduk" */
function slugify(string $text): string
{
    $map = ['ç' => 'c', 'Ç' => 'c', 'ğ' => 'g', 'Ğ' => 'g', 'ı' => 'i', 'I' => 'i', 'İ' => 'i', 'ö' => 'o', 'Ö' => 'o', 'ş' => 's', 'Ş' => 's', 'ü' => 'u', 'Ü' => 'u'];
    $slug = strtolower(strtr($text, $map));
    $slug = preg_replace('/[^a-z0-9]+/', '-', $slug) ?? '';
    $slug = trim(substr(trim($slug, '-'), 0, 80), '-');
    return $slug !== '' ? $slug : 'yazi';
}

function unique_slug(string $slug, ?string $exceptId = null): string
{
    $taken = [];
    foreach (all_posts() as $post) {
        if ($post->id !== $exceptId) {
            $taken[$post->data->slug] = true;
        }
    }
    $candidate = $slug;
    for ($n = 2; isset($taken[$candidate]); $n++) {
        $candidate = substr($slug, 0, 76) . '-' . $n;
    }
    return $candidate;
}

function post_list_view(object $post): array
{
    $d = $post->data;
    return [
        'slug' => $d->slug,
        'date' => $d->date,
        'title' => $d->title,
        'summary' => $d->summary,
        'cover' => (string) ($d->cover ?? ''),
        'coverAlt' => $d->coverAlt ?? new stdClass(),
        'tags' => $d->tags ?? [],
        'languages' => post_languages($d),
        'readingMinutes' => reading_minutes(text_of($d->body, 'tr')),
    ];
}

function post_public_view(object $post): array
{
    return post_list_view($post) + ['body' => $post->data->body, 'updatedAt' => $post->updatedAt];
}

function post_admin_summary(object $post): array
{
    return [
        'id' => $post->id,
        'slug' => $post->data->slug,
        'status' => $post->data->status,
        'title' => text_of($post->data->title, 'tr'),
        'date' => $post->data->date,
        'languages' => post_languages($post->data),
        'updatedAt' => $post->updatedAt,
        'publishedAt' => $post->publishedAt ?? null,
    ];
}

/** Şema + yayın kuralları + slug benzersizliği. */
function validate_post($data, ?string $exceptId): void
{
    validate_with('post.schema.json', 'src/blog/post.schema.json', $data);
    $errors = [];
    if ($data->status === 'yayinda') {
        foreach (['title' => 'Başlık', 'summary' => 'Özet', 'body' => 'Metin'] as $field => $label) {
            if (text_of($data->{$field}, 'tr') === '') {
                $errors[] = ['path' => "/{$field}/tr", 'keyword' => 'required', 'message' => "{$label} (Türkçe) yayınlamak için gerekli."];
            }
        }
    }
    // İngilizce ya hiç yok ya da başlık + metin birlikte var
    $enTitle = text_of($data->title, 'en') !== '';
    $enBody = text_of($data->body, 'en') !== '';
    if ($enTitle !== $enBody) {
        $errors[] = ['path' => $enTitle ? '/body/en' : '/title/en', 'keyword' => 'required', 'message' => 'İngilizce sürüm için başlık ve metin birlikte gerekli (ya da ikisini de boş bırakın).'];
    }
    if (unique_slug($data->slug, $exceptId) !== $data->slug) {
        $errors[] = ['path' => '/slug', 'keyword' => 'unique', 'message' => 'Bu adres başka bir yazıda kullanılıyor.'];
    }
    if ($errors) {
        fail(422, 'invalid_content', 'Bilgiler eksik ya da hatalı.', ['errors' => $errors]);
    }
}

// ------------------------------------------------------------------ panel (yönetici)

function handle_posts_list(): void
{
    require_admin(false);
    send_json(200, ['items' => array_map('post_admin_summary', all_posts())], ['Cache-Control' => 'no-store']);
}

/** Yeni taslak. Gövdede { data } varsa (panelin hazır taslakları) onunla, taslak olarak oluşturur. */
function handle_post_create(): void
{
    require_admin();
    $body = read_json_body();
    $post = with_posts_lock(function () use ($body) {
        if ($body instanceof stdClass && ($body->data ?? null) instanceof stdClass) {
            $data = $body->data;
            $data->status = 'taslak';
            $data->slug = unique_slug(slugify((string) ($data->slug ?? '') ?: text_of($data->title ?? null, 'tr')));
            validate_post($data, null);
        } else {
            $data = (object) [
                'status' => 'taslak',
                'slug' => unique_slug('yeni-yazi'),
                'date' => istanbul_today(),
                'title' => (object) ['tr' => ''],
                'summary' => (object) ['tr' => ''],
                'body' => (object) ['tr' => ''],
                'cover' => '',
                'coverAlt' => (object) ['tr' => ''],
                'tags' => [],
            ];
        }
        $post = (object) [
            'id' => 'p_' . bin2hex(random_bytes(6)),
            'createdAt' => now_iso(),
            'updatedAt' => now_iso(),
            'publishedAt' => null,
            'data' => $data,
        ];
        write_post($post);
        return $post;
    });
    send_json(201, ['post' => $post], ['Cache-Control' => 'no-store']);
}

function handle_post_get(string $id): void
{
    require_admin(false);
    $post = read_post($id);
    if ($post === null) {
        fail(404, 'not_found', 'Yazı bulunamadı.');
    }
    send_json(200, ['post' => $post], ['Cache-Control' => 'no-store']);
}

function handle_post_update(string $id): void
{
    require_admin();
    $data = read_json_body();
    $post = with_posts_lock(function () use ($id, $data) {
        $post = read_post($id);
        if ($post === null) {
            fail(404, 'not_found', 'Yazı bulunamadı.');
        }
        validate_post($data, $id);
        if ($data->status === 'yayinda' && ($post->publishedAt ?? null) === null) {
            $post->publishedAt = now_iso();
        }
        $post->data = $data;
        $post->updatedAt = now_iso();
        write_post($post);
        return $post;
    });
    send_json(200, ['post' => $post], ['Cache-Control' => 'no-store']);
}

function handle_post_delete(string $id): void
{
    require_admin();
    if (read_post($id) === null) {
        fail(404, 'not_found', 'Yazı bulunamadı.');
    }
    @unlink(post_file($id));
    send_json(200, ['deleted' => true]);
}

// ------------------------------------------------------------------ herkese açık okuma

/** ETag'li JSON (Cloudflare W/ ön ekini de tanır). */
function send_public_json(array $data): void
{
    $json = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    header('ETag: "' . sha1($json) . '"');
    header('Cache-Control: no-cache');
    if (etag_hash((string) ($_SERVER['HTTP_IF_NONE_MATCH'] ?? '')) === sha1($json)) {
        http_response_code(304);
        exit;
    }
    header('Content-Type: application/json; charset=utf-8');
    echo $json;
    exit;
}

function handle_blog_list(): void
{
    send_public_json(['items' => array_map('post_list_view', published_posts())]);
}

function handle_blog_post(string $slug): void
{
    $post = find_published_post($slug);
    if ($post === null) {
        fail(404, 'not_found', 'Yazı bulunamadı.');
    }
    send_public_json(['post' => post_public_view($post)]);
}

// ------------------------------------------------------------------ sayfa (paylaşım önizlemesi) ve site haritası

function site_origin(): string
{
    $host = (string) ($_SERVER['HTTP_HOST'] ?? '');
    return preg_match('/^[a-z0-9.-]+(:\d+)?$/i', $host) === 1 ? 'https://' . strtolower($host) : SITE_FALLBACK_ORIGIN;
}

function h(string $text): string
{
    return htmlspecialchars($text, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/** Mevcut <meta>yı değiştirir, yoksa </head> öncesine ekler. */
function set_meta(string $html, string $attr, string $key, string $value): string
{
    $tag = '<meta ' . $attr . '="' . $key . '" content="' . h($value) . '" />';
    $pattern = '#<meta\s+' . $attr . '="' . preg_quote($key, '#') . '"\s+content="[^"]*"\s*/?>#';
    $html = preg_replace_callback($pattern, fn () => $tag, $html, 1, $count) ?? $html;
    return $count > 0 ? $html : str_replace('</head>', "    {$tag}\n  </head>", $html);
}

function remove_meta(string $html, string $attr, string $key): string
{
    return preg_replace('#\s*<meta\s+' . $attr . '="' . preg_quote($key, '#') . '"\s+content="[^"]*"\s*/?>#', '', $html) ?? $html;
}

function index_html(): string
{
    // Sunucuda: gokhan.codes/index.html (api/lib'in iki üstü). Yerelde/testte: depo kökündeki index.html.
    foreach ([dirname(__DIR__, 2) . '/index.html', dirname(__DIR__, 3) . '/index.html'] as $file) {
        if (is_file($file)) {
            return (string) file_get_contents($file);
        }
    }
    throw new RuntimeException('index.html bulunamadı.');
}

/** /blog ve /blog/<slug>: SPA sayfası, yazıya özel başlık/özet/görselle. */
function handle_blog_page(?string $slug): void
{
    $origin = site_origin();
    $html = index_html();
    $status = 200;

    if ($slug === null) {
        $title = 'Blog | G.Codes';
        $description = 'Gökhan Şişman’ın SaaS, web ve entegrasyon projelerinden notlar ve deneyimler.';
        $url = $origin . '/blog';
        $type = 'website';
        $image = null;
        $jsonLd = null;
    } elseif (($post = find_published_post($slug)) !== null) {
        $d = $post->data;
        $title = text_of($d->title, 'tr') . ' | G.Codes Blog';
        $description = text_of($d->summary, 'tr');
        $url = $origin . '/blog/' . $d->slug;
        $type = 'article';
        $cover = (string) ($d->cover ?? '');
        $image = $cover === '' ? null : (str_starts_with($cover, 'https://') ? $cover : $origin . $cover);
        $jsonLd = [
            '@context' => 'https://schema.org',
            '@type' => 'BlogPosting',
            'headline' => text_of($d->title, 'tr'),
            'description' => $description,
            'datePublished' => $d->date,
            'dateModified' => substr((string) $post->updatedAt, 0, 10),
            'inLanguage' => 'tr',
            'mainEntityOfPage' => $url,
            'author' => ['@type' => 'Person', 'name' => 'Gökhan Şişman', 'url' => $origin . '/'],
        ] + ($image ? ['image' => $image] : []);
    } else {
        $status = 404;
        $title = 'Yazı bulunamadı | G.Codes';
        $description = 'Aradığınız yazı bulunamadı.';
        $url = $origin . '/blog';
        $type = 'website';
        $image = null;
        $jsonLd = null;
        $html = set_meta($html, 'name', 'robots', 'noindex');
    }

    $html = preg_replace_callback('#<title>.*?</title>#s', fn () => '<title>' . h($title) . '</title>', $html, 1) ?? $html;
    $html = set_meta($html, 'name', 'description', $description);
    $html = set_meta($html, 'property', 'og:type', $type);
    $html = set_meta($html, 'property', 'og:url', $url);
    $html = set_meta($html, 'property', 'og:title', $title);
    $html = set_meta($html, 'property', 'og:description', $description);
    $html = set_meta($html, 'name', 'twitter:title', $title);
    $html = set_meta($html, 'name', 'twitter:description', $description);
    if ($image !== null) {
        // Kapak görselinin boyutu bilinmiyor: sabit 1200x630 bilgisi kaldırılır
        $html = remove_meta($html, 'property', 'og:image:width');
        $html = remove_meta($html, 'property', 'og:image:height');
        $html = set_meta($html, 'property', 'og:image', $image);
        $html = set_meta($html, 'name', 'twitter:image', $image);
        $html = set_meta($html, 'property', 'og:image:alt', $title);
    }
    $html = preg_replace_callback('#<link\s+rel="canonical"\s+href="[^"]*"\s*/?>#', fn () => '<link rel="canonical" href="' . h($url) . '" />', $html, 1) ?? $html;
    if ($jsonLd !== null) {
        $script = '<script type="application/ld+json">' . json_encode($jsonLd, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG) . '</script>';
        $html = str_replace('</head>', "    {$script}\n  </head>", $html);
    }

    http_response_code($status);
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-cache');
    header('X-Content-Type-Options: nosniff');
    echo $html;
    exit;
}

function handle_sitemap(): void
{
    $origin = site_origin();
    $urls = [[$origin . '/', null], [$origin . '/blog', null]];
    foreach (published_posts() as $post) {
        $urls[] = [$origin . '/blog/' . $post->data->slug, substr((string) $post->updatedAt, 0, 10)];
    }
    $xml = '<?xml version="1.0" encoding="UTF-8"?>' . "\n" . '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";
    foreach ($urls as [$loc, $lastmod]) {
        $xml .= '  <url><loc>' . h($loc) . '</loc>' . ($lastmod ? '<lastmod>' . h($lastmod) . '</lastmod>' : '') . "</url>\n";
    }
    $xml .= "</urlset>\n";
    header('Content-Type: application/xml; charset=utf-8');
    header('Cache-Control: public, max-age=3600');
    echo $xml;
    exit;
}
