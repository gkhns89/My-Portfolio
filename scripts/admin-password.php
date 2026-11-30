<?php
// Yönetici şifresi için config.php üretir.
//
//   php scripts/admin-password.php            → şifreyi sorar, sunucuya konacak config.php içeriğini yazdırır
//   php scripts/admin-password.php --write    → yerel geliştirme için portfolio-data/config.php dosyasına yazar
//
// Sunucuda dosya: public_html'in BİR ÜST klasöründe portfolio-data/config.php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    exit(1);
}

fwrite(STDOUT, 'Yönetici şifresi (en az 12 karakter): ');
$password = rtrim((string) fgets(STDIN), "\r\n");
if (mb_strlen($password) < 12) {
    fwrite(STDERR, "Şifre en az 12 karakter olmalı.\n");
    exit(1);
}

$config = "<?php\n// Yönetim paneli ayarları — bu dosyayı paylaşmayın, web kökünün dışında tutun.\nreturn [\n    'admin_password_hash' => " . var_export(password_hash($password, PASSWORD_DEFAULT), true) . ",\n];\n";

if (in_array('--write', $argv, true)) {
    $dir = dirname(__DIR__) . '/portfolio-data';
    if (!is_dir($dir)) {
        mkdir($dir, 0750, true);
    }
    file_put_contents($dir . '/config.php', $config);
    fwrite(STDOUT, "Yazıldı: {$dir}/config.php\n");
} else {
    fwrite(STDOUT, "\n--- config.php ---\n" . $config);
}
