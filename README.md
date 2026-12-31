# Ridgefall — 3D Open-World Game for Android & Web

Стилизованная 3D-игра с открытым миром для **Android** (и браузера), собранная на **Three.js + Vite + Capacitor** с кастомными 3D-моделями, созданными процедурно в **Blender (`bpy`)**.

![Ridgefall Icon](assets/icon/ridgefall-icon.jpg)

## Что внутри

- **Средний открытый мир (`440 × 440` м)** — процедурный ландшафт долины, грунтовая кольцевая дорога, горное озеро, снежные вершины по периметру, плавающие облака, туман и градиентное небо.
- **Оптимизация для Android** — батчинг деревьев и камней через `InstancedMesh` (300+ объектов в минимальном числе draw calls), ограничение `devicePixelRatio <= 2`, компактная теневая карта, следующая за игроком, лёгкие low-poly `.glb` модели.
- **3D-модели из Blender (`scripts/blender/`)**:
  - `character.glb` — герой с отдельными руками, ногами и головой (анимация ходьбы/бега).
  - `car_suv.glb` — оранжевый внедорожник 4×4 (4 отдельных колеса с вращением и поворотом передней оси).
  - `helicopter.glb` — жёлто-графитовый вертолёт (отдельные основной и хвостовой винты).
  - `pine_tree.glb`, `broadleaf_tree.glb`, `rock_boulder.glb`, `wooden_cabin.glb`, `watchtower.glb`, `helipad.glb`.
- **Транспорт** — можно подходить и садиться в **джип 4×4** и **вертолёт**, кататься по дорогам и горам, взлетать, садиться на вертолётную площадку и выходить обратно.
- **Управление для Android + ПК**:
  - **Android / Touch**: виртуальный джойстик слева, вращение камеры свайпом справа, кнопки `▲` (прыжок/вверх), `▼` (вниз), `⚡` (бег/турбо), `E` (сесть/выйти).
  - **ПК**: `WASD`/стрелки, мышь (зажать и вести), `Shift` — бег/турбо, `Пробел` — прыжок/вверх, `Ctrl`/`C` — вниз, `E` — транспорт.
- **Живая миникарта** с озером, дорогой, хижиной, вышкой, площадкой, джипом и вертолётом.

## Превью 3D-моделей

| Мир и пропсы | Персонаж | Внедорожник 4×4 | Вертолёт |
| --- | --- | --- | --- |
| ![World Props](assets/previews/world_props_preview.png) | ![Character](assets/previews/character_preview.png) | ![SUV](assets/previews/car_suv_preview.png) | ![Helicopter](assets/previews/helicopter_preview.png) |

## Запуск и сборка

```bash
npm install
npm run dev       # локальный запуск
npm run build     # продакшн-сборка в dist/
```

## Перегенерация 3D-моделей через Blender

```bash
blender --background --python-exit-code 1 --python scripts/blender/build_world_assets.py
blender --background --python-exit-code 1 --python scripts/blender/build_entities.py
```

## Сборка под Android (Capacitor)

```bash
npm install -D @capacitor/cli
npm install @capacitor/core @capacitor/android
npx cap add android
npm run android:sync
npm run android:open
```
