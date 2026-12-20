<?php

declare(strict_types=1);

namespace Dots\Icons;

use InvalidArgumentException;
use RuntimeException;

final class Icon
{
    private static int $serial = 0;

    public static function render(string $name, string $family = 'Line', int $size = 24, string $label = ''): string
    {
        $key = $name . '-' . strtolower($family);
        if (!preg_match('/^[a-z]+(?:-[a-z]+)*$/D', $name) || !preg_match('/^[a-zA-Z]+$/D', $family)) {
            throw new InvalidArgumentException('Invalid icon name or style');
        }

        $path = __DIR__ . '/svg/' . $key . '.svg';
        if (!is_file($path)) {
            throw new InvalidArgumentException('Unknown icon');
        }
        $svg = file_get_contents($path);
        if ($svg === false) {
            throw new RuntimeException('Unable to read icon');
        }
        $size = min(512, max(12, $size));
        $prefix = 'dots-' . ++self::$serial . '-';
        $svg = str_replace(['id="d', 'url(#d'], ['id="' . $prefix, 'url(#' . $prefix], $svg);
        $svg = preg_replace('/width="24" height="24"/', 'width="' . $size . '" height="' . $size . '"', $svg, 1);

        return $label === '' ? $svg : str_replace('aria-hidden="true"', 'role="img" aria-label="' .
            htmlspecialchars($label, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . '"', $svg);
    }
}
