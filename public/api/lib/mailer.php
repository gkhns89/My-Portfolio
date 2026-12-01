<?php
// E-posta gönderimi. Panelde (Ayarlar > E-posta, lib/settings.php) ya da config.php'de 'smtp' varsa SMTP, yoksa PHP mail().
// Başarısızlıkta nedeni anlatan RuntimeException fırlatır (şifre mesajlara yazılmaz).
//
// config.php örneği (sunucuda, web kökünün dışında):
//   'smtp' => [
//       'host' => 'mail.gokhan.codes',  // cPanel > E-posta Hesapları > Bağlan cihazlar'daki "Giden sunucu"
//       'port' => 465,                  // 465 = SSL, 587 = STARTTLS
//       'user' => 'noreply@gokhan.codes',
//       'pass' => '…',
//       // 'secure' => 'ssl' | 'tls',   // boşsa porta göre seçilir
//       // 'verify_peer' => false,      // sertifika ana bilgisayar adıyla eşleşmiyorsa
//   ],
declare(strict_types=1);

const SMTP_TIMEOUT_SECONDS = 15;
const MAIL_FROM_NAME = 'G.Codes'; // gönderen adı (marka yazımı: G.Codes)

/** @throws RuntimeException */
function deliver_mail(string $from, string $to, string $subject, string $body, string $replyTo = ''): void
{
    $config = config();
    if (($config['mail_transport'] ?? '') === 'log') { // yerel geliştirme / testler
        file_put_contents(
            data_dir() . '/mail.log',
            json_encode(['from' => $from, 'to' => $to, 'replyTo' => $replyTo, 'subject' => $subject, 'body' => $body], JSON_UNESCAPED_UNICODE) . "\n",
            FILE_APPEND | LOCK_EX
        );
        return;
    }
    $smtp = active_smtp(); // panel (Ayarlar > E-posta) → config.php 'smtp' → yok
    if ($smtp !== null) {
        smtp_send($smtp, $from !== '' ? $from : (string) ($smtp['user'] ?? ''), $to, $subject, $body, $replyTo);
        return;
    }
    php_mail_send($from, $to, $subject, $body, $replyTo);
}

function encode_header(string $text): string
{
    return '=?UTF-8?B?' . base64_encode($text) . '?=';
}

function message_headers(string $from, string $to, string $subject, string $replyTo = ''): array
{
    $domain = substr(strrchr($from, '@') ?: '@localhost', 1);
    $headers = [
        'Date: ' . date('r'),
        'From: ' . encode_header(MAIL_FROM_NAME) . " <{$from}>",
        "To: <{$to}>",
        'Subject: ' . encode_header($subject),
        'Message-ID: <' . bin2hex(random_bytes(12)) . "@{$domain}>",
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
    ];
    if ($replyTo !== '') {
        $headers[] = "Reply-To: <{$replyTo}>"; // müşteri yanıtlarsa noreply'a değil buraya
    }
    return $headers;
}

/** @throws RuntimeException */
function php_mail_send(string $from, string $to, string $subject, string $body, string $replyTo = ''): void
{
    if (!function_exists('mail')) {
        throw new RuntimeException('Bu sunucuda PHP mail() kapalı. Panelde Ayarlar > E-posta bölümünden SMTP ayarlarını girin.');
    }
    $headers = ['MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64'];
    if ($from !== '') {
        $headers[] = 'From: ' . encode_header(MAIL_FROM_NAME) . " <{$from}>";
    }
    if ($replyTo !== '') {
        $headers[] = "Reply-To: <{$replyTo}>";
    }
    try {
        $ok = mail($to, encode_header($subject), chunk_split(base64_encode($body)), implode("\r\n", $headers), $from !== '' ? '-f' . $from : '');
    } catch (Throwable $e) {
        throw new RuntimeException('PHP mail() çalıştırılamadı: ' . $e->getMessage() . ' — Ayarlar > E-posta bölümünden SMTP ayarlarını girin.');
    }
    if (!$ok) {
        throw new RuntimeException('Sunucu e-postayı kabul etmedi (PHP mail()). Ayarlar > E-posta bölümünden SMTP ayarlarını girin.');
    }
}

/** @throws RuntimeException */
function smtp_send(array $smtp, string $from, string $to, string $subject, string $body, string $replyTo = ''): void
{
    $host = (string) $smtp['host'];
    $port = (int) ($smtp['port'] ?? 465);
    $secure = (string) ($smtp['secure'] ?? ($port === 465 ? 'ssl' : 'tls')); // 'none' yalnız testler için
    $user = (string) ($smtp['user'] ?? '');
    $pass = (string) ($smtp['pass'] ?? '');
    if ($from === '') {
        throw new RuntimeException('Gönderen adres boş. Ayarlar > E-posta bölümünde "Gönderen adres"i doldurun.');
    }

    $verify = (bool) ($smtp['verify_peer'] ?? true);
    $context = stream_context_create(['ssl' => [
        'verify_peer' => $verify,
        'verify_peer_name' => $verify,
        'peer_name' => $host,
        'SNI_enabled' => true,
    ]]);
    $scheme = $secure === 'ssl' ? 'ssl://' : 'tcp://';
    $socket = @stream_socket_client($scheme . $host . ':' . $port, $errno, $errstr, SMTP_TIMEOUT_SECONDS, STREAM_CLIENT_CONNECT, $context);
    if ($socket === false) {
        $detail = trim($errstr) !== '' ? trim($errstr) : (error_get_last()['message'] ?? 'bilinmeyen hata');
        throw new RuntimeException("SMTP sunucusuna bağlanılamadı ({$host}:{$port}): {$detail}");
    }
    stream_set_timeout($socket, SMTP_TIMEOUT_SECONDS);

    $read = function () use ($socket): string {
        $response = '';
        while (($line = fgets($socket, 1024)) !== false) {
            $response .= $line;
            if (strlen($line) < 4 || $line[3] === ' ') {
                break;
            }
        }
        return $response;
    };
    $expect = function (array $codes, string $step) use ($read): string {
        $response = $read();
        if (!in_array((int) substr($response, 0, 3), $codes, true)) {
            $text = trim($response) !== '' ? trim(preg_replace('/\s+/', ' ', $response)) : 'yanıt yok (zaman aşımı)';
            throw new RuntimeException("SMTP {$step} adımı başarısız: {$text}");
        }
        return $response;
    };
    $command = function (string $line, array $codes, string $step) use ($socket, $expect): string {
        fwrite($socket, $line . "\r\n");
        return $expect($codes, $step);
    };

    try {
        $expect([220], 'bağlantı');
        $helo = preg_replace('/[^A-Za-z0-9.-]/', '', (string) ($_SERVER['SERVER_NAME'] ?? 'localhost')) ?: 'localhost';
        $command("EHLO {$helo}", [250], 'EHLO');
        if ($secure === 'tls') {
            $command('STARTTLS', [220], 'STARTTLS');
            if (!@stream_socket_enable_crypto($socket, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) {
                throw new RuntimeException('SMTP STARTTLS şifrelemesi kurulamadı (sertifika?).');
            }
            $command("EHLO {$helo}", [250], 'EHLO');
        }
        if ($user !== '') {
            $command('AUTH LOGIN', [334], 'AUTH');
            $command(base64_encode($user), [334], 'kullanıcı adı');
            $command(base64_encode($pass), [235], 'kimlik doğrulama (kullanıcı adı / şifre)');
        }
        $command("MAIL FROM:<{$from}>", [250], 'gönderen (MAIL FROM)');
        $command("RCPT TO:<{$to}>", [250, 251], 'alıcı (RCPT TO)');
        $command('DATA', [354], 'DATA');
        // base64 gövde satırları '.' ile başlayamaz; nokta kaçışı gerekmez
        $message = implode("\r\n", message_headers($from, $to, $subject, $replyTo)) . "\r\n\r\n" . rtrim(chunk_split(base64_encode($body), 76, "\r\n"));
        fwrite($socket, $message . "\r\n.\r\n");
        $expect([250], 'gönderim');
        fwrite($socket, "QUIT\r\n");
    } finally {
        fclose($socket);
    }
}
