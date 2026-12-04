<?php

/**
 * Keep /lp as an Inertia route even though public/lp/ exists for static assets.
 * PHP's built-in server (artisan serve) would otherwise 404 this directory.
 */
require __DIR__.'/../index.php';
