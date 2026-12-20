# Dots Icons for PHP

[Browse the icons and styles](https://icons.dots.to). This package renders local static SVGs in PHP 8.1+ and provides a Blade component for Laravel.

For local use, extract the PHP ZIP into dots-php. Load `dots-php/Icon.php` directly or register the folder as a Composer path repository. For a local Composer installation run the following in a test project.

    composer config repositories.dots '{"type":"path","url":"./dots-php","options":{"versions":{"marktopper/dots-icons":"dev-local"}}}'
    composer require marktopper/dots-icons:dev-local

Once the official Packagist listing is live, use `composer require marktopper/dots-icons`.

```php
require 'vendor/autoload.php';

use Dots\Icons\Icon;

echo Icon::render('bell', 'Duet', 32, 'Notifications');
```

With Laravel package discovery enabled, use `<x-dots::icon name="bell" family="Duet" :size="32" label="Notifications" />`. Livewire can bind the name with `:name="$saved ? 'check' : 'save'"`.

Omit the label for decorative images, and name icon-only buttons. Unknown icon or family names throw InvalidArgumentException. Animations require the [JavaScript library or an animated SVG](https://icons.dots.to/studio.html).

The PHP code is MIT licensed. Original Dots icon artwork is CC0 1.0. [Source and issues](https://github.com/marktopper/icons.dots.to).
