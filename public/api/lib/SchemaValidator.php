<?php
// content.schema.json'un kullandığı JSON Schema alt kümesini doğrular
// ($ref, type, const, enum, required, properties, additionalProperties, items,
//  minItems/maxItems, uniqueItems, minLength/maxLength, pattern, minimum/maximum, format: email).
// Şemaya yeni bir anahtar kelime eklenirse burada da desteklenmeli; desteklenmeyen
// $ref biçimleri hata fırlatır, sessizce geçilmez.
declare(strict_types=1);

final class SchemaValidator
{
    private object $root;
    private array $errors = [];

    public function __construct(object $root)
    {
        $this->root = $root;
    }

    /** @return array<int, array{path: string, keyword: string, message: string}> */
    public function validate($data): array
    {
        $this->errors = [];
        $this->check($this->root, $data, '');
        return $this->errors;
    }

    private function resolve(object $schema): object
    {
        $guard = 0;
        while (isset($schema->{'$ref'})) {
            $ref = $schema->{'$ref'};
            if (strpos($ref, '#/') !== 0 || ++$guard > 32) {
                throw new RuntimeException('Desteklenmeyen $ref: ' . $ref);
            }
            $node = $this->root;
            foreach (explode('/', substr($ref, 2)) as $part) {
                $part = str_replace(['~1', '~0'], ['/', '~'], $part);
                if (!is_object($node) || !property_exists($node, $part)) {
                    throw new RuntimeException('Çözülemeyen $ref: ' . $ref);
                }
                $node = $node->$part;
            }
            $schema = $node;
        }
        return $schema;
    }

    private function add(string $path, string $keyword, string $message): void
    {
        $this->errors[] = ['path' => $path === '' ? '/' : $path, 'keyword' => $keyword, 'message' => $message];
    }

    private function check(object $schema, $value, string $path): void
    {
        $s = $this->resolve($schema);

        if (property_exists($s, 'const') && !$this->equals($value, $s->const)) {
            $this->add($path, 'const', 'Değer ' . json_encode($s->const, JSON_UNESCAPED_UNICODE) . ' olmalı.');
            return;
        }
        if (isset($s->enum)) {
            $match = false;
            foreach ($s->enum as $option) {
                if ($this->equals($value, $option)) {
                    $match = true;
                    break;
                }
            }
            if (!$match) {
                $this->add($path, 'enum', 'İzin verilen değerlerden biri olmalı: ' . json_encode($s->enum, JSON_UNESCAPED_UNICODE));
                return;
            }
        }
        if (isset($s->type) && !$this->isType($value, $s->type)) {
            $this->add($path, 'type', 'Tür ' . (is_array($s->type) ? implode('|', $s->type) : $s->type) . ' olmalı.');
            return;
        }

        if (is_string($value)) {
            // mbstring kapalı sunucularda da çalışsın: UTF-8 karakter sayısı
            $length = function_exists('mb_strlen') ? mb_strlen($value, 'UTF-8') : (int) preg_match_all('/./us', $value);
            if (isset($s->minLength) && $length < $s->minLength) {
                $this->add($path, 'minLength', $s->minLength === 1 ? 'Boş bırakılamaz.' : "En az {$s->minLength} karakter olmalı.");
            }
            if (isset($s->maxLength) && $length > $s->maxLength) {
                $this->add($path, 'maxLength', "En fazla {$s->maxLength} karakter olabilir.");
            }
            if (isset($s->pattern) && preg_match('~' . str_replace('~', '\~', $s->pattern) . '~u', $value) !== 1) {
                $this->add($path, 'pattern', 'Biçim geçersiz (' . $s->pattern . ').');
            }
            if (($s->format ?? null) === 'email' && filter_var($value, FILTER_VALIDATE_EMAIL) === false) {
                $this->add($path, 'format', 'Geçerli bir e-posta adresi olmalı.');
            }
        }

        if (is_int($value) || is_float($value)) {
            if (isset($s->minimum) && $value < $s->minimum) {
                $this->add($path, 'minimum', "En az {$s->minimum} olmalı.");
            }
            if (isset($s->maximum) && $value > $s->maximum) {
                $this->add($path, 'maximum', "En fazla {$s->maximum} olabilir.");
            }
        }

        if (is_array($value)) {
            if (isset($s->minItems) && count($value) < $s->minItems) {
                $this->add($path, 'minItems', "En az {$s->minItems} öğe olmalı.");
            }
            if (isset($s->maxItems) && count($value) > $s->maxItems) {
                $this->add($path, 'maxItems', "En fazla {$s->maxItems} öğe olabilir.");
            }
            if (!empty($s->uniqueItems)) {
                $seen = [];
                foreach ($value as $i => $item) {
                    $key = json_encode($item);
                    if (isset($seen[$key])) {
                        $this->add("$path/$i", 'uniqueItems', 'Tekrarlanan öğe.');
                    }
                    $seen[$key] = true;
                }
            }
            if (isset($s->items) && is_object($s->items)) {
                foreach ($value as $i => $item) {
                    $this->check($s->items, $item, "$path/$i");
                }
            }
        }

        if ($value instanceof stdClass) {
            foreach ($s->required ?? [] as $key) {
                if (!property_exists($value, $key)) {
                    $this->add($path . '/' . $this->escape($key), 'required', 'Zorunlu alan eksik.');
                }
            }
            $properties = $s->properties ?? new stdClass();
            $additional = $s->additionalProperties ?? true;
            foreach (get_object_vars($value) as $key => $item) {
                $child = $path . '/' . $this->escape((string) $key);
                if (property_exists($properties, (string) $key)) {
                    $this->check($properties->$key, $item, $child);
                } elseif ($additional === false) {
                    $this->add($child, 'additionalProperties', 'Tanımsız alan.');
                } elseif (is_object($additional)) {
                    $this->check($additional, $item, $child);
                }
            }
        }
    }

    private function isType($value, $type): bool
    {
        foreach ((array) $type as $t) {
            $ok = ($t === 'object' && $value instanceof stdClass)
                || ($t === 'array' && is_array($value))
                || ($t === 'string' && is_string($value))
                || ($t === 'integer' && is_int($value))
                || ($t === 'number' && (is_int($value) || is_float($value)))
                || ($t === 'boolean' && is_bool($value))
                || ($t === 'null' && $value === null);
            if ($ok) {
                return true;
            }
        }
        return false;
    }

    private function equals($a, $b): bool
    {
        return json_encode($a) === json_encode($b);
    }

    private function escape(string $key): string
    {
        return str_replace(['~', '/'], ['~0', '~1'], $key);
    }
}
