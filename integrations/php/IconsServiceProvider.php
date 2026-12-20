<?php

namespace Dots\Icons;

use Illuminate\Support\Facades\Blade;
use Illuminate\Support\ServiceProvider;

final class IconsServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        Blade::anonymousComponentPath(__DIR__ . '/views', 'dots');
    }
}
