# Dots Icons for PHP

[Browse the icons and styles](https://icons.dots.to). This package renders local static SVGs in PHP 8.1+ and provides a Blade component for Laravel.

Install the [Composer package](https://packagist.org/packages/marktopper/dots-icons) from Packagist.

    composer require marktopper/dots-icons

The [PHP distribution](https://github.com/icondots/dots-icons-php) keeps its original Composer name so existing projects can continue receiving updates.

For local use, extract the PHP ZIP into dots-php. Load `dots-php/Icon.php` directly or register the folder as a Composer path repository. For a local Composer installation run the following in a test project.

    composer config repositories.dots '{"type":"path","url":"./dots-php","options":{"versions":{"marktopper/dots-icons":"dev-local"}}}'
    composer require marktopper/dots-icons:dev-local

```php
require 'vendor/autoload.php';

use Dots\Icons\Icon;

echo Icon::render('bell', 'Duet', 32, 'Notifications');
```

With Laravel package discovery enabled, use `<x-dots::icon name="bell" family="Duet" :size="32" label="Notifications" />`. Livewire can bind the name with `:name="$saved ? 'check' : 'save'"`.

Omit the label for decorative images, and name icon-only buttons. Unknown icon or family names throw InvalidArgumentException. Animations require the [JavaScript library or an animated SVG](https://icons.dots.to/studio.html).

The PHP code is MIT licensed. Original Dots icon artwork is CC0 1.0. [Icon sources](https://github.com/icondots/icons.dots.to) · [Report an issue](https://github.com/icondots/icons.dots.to/issues).
