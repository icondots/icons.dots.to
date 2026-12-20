@props(['name', 'family' => 'Line', 'size' => 24, 'label' => ''])
<span {{ $attributes }}>{!! \Dots\Icons\Icon::render($name, $family, (int) $size, $label) !!}</span>
