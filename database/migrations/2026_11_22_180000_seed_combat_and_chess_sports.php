<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use App\Models\Sport;

return new class extends Migration {
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        $sports = [
            [
                'name' => 'Jiu-Jitsu',
                'slug' => 'jiu-jitsu',
                'category_type' => 'combat',
                'icon_name' => 'swords'
            ],
            [
                'name' => 'Judô',
                'slug' => 'judo',
                'category_type' => 'combat',
                'icon_name' => 'swords'
            ],
            [
                'name' => 'Karatê',
                'slug' => 'karate',
                'category_type' => 'combat',
                'icon_name' => 'swords'
            ],
            [
                'name' => 'Boxe',
                'slug' => 'boxe',
                'category_type' => 'combat',
                'icon_name' => 'boxing-glove'
            ],
            [
                'name' => 'Muay Thai',
                'slug' => 'muay-thai',
                'category_type' => 'combat',
                'icon_name' => 'boxing-glove'
            ],
            [
                'name' => 'Xadrez',
                'slug' => 'xadrez',
                'category_type' => 'table',
                'icon_name' => 'chess-knight'
            ],
        ];

        foreach ($sports as $s) {
            Sport::firstOrCreate(['slug' => $s['slug']], $s);
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // Safe down: do not delete data in production
    }
};
