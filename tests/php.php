<?php

require __DIR__ . '/../dist/php/Icon.php';

use Dots\Icons\Icon;

$svg = Icon::render('bell', 'Glass', 42, '<script>');
if (!str_contains($svg, 'width="42"') || !str_contains($svg, '&lt;script&gt;') || !str_contains($svg, 'url(#dots-1-')) {
    throw new Exception('Unexpected SVG');
}
try {
    Icon::render('../invalid');
    throw new Exception('Accepted an invalid name');
} catch (InvalidArgumentException $expected) {
    echo "PHP SVG checks passed\n";
}
