# 게임 리소스

[프로젝트 README](../README.md) · [게임 기획](game-design.md)

## 타이틀 화면 배경

`src/assets/title-harbor.webp`는 내장 ImageGen으로 생성한 16:9 원본 항구 일러스트다. 타이틀과 메뉴는 페이지에서 렌더링한다.

> Use case: stylized-concept. Create an original 16:9 full-bleed pixel-art pirate game menu backdrop, no interface and no text. View from a high bluff overlooking a Caribbean-inspired rocky harbor at dusk: silhouetted palms and dock lanterns at the far left, an original dark three-masted ship with crimson sails and a tiny rose emblem in the right third, teal waves, a band of muted amber light at the horizon, and volcanic cliffs in shadow. Keep the center from top through bottom comparatively dark and quiet so a centered game emblem and a stack of real HTML buttons can be placed on top. Deep indigo and marine teal, garnet accents, old gold highlights. Refined 32-bit pixel art with clearly visible hand-placed clusters, crisp stepped contours, and atmospheric layers. Distinct original landscape, no characters, no existing game artwork, no logos, no type, no borders, no watermark.

타이틀, 세로 메뉴, 주요 화면 제목에는 YoonDesign의 East Sea Dokdo 표시용 서체를 사용한다. 현재 문구에 필요한 글자를 담은 공식 WOFF2를 `src/assets/east-sea-dokdo-title.woff2`에 두었다. 표시용 글자를 추가하려면 Google Fonts의 `text` 범위를 갱신한다. 라이선스는 [배포 파일](../public/licenses/east-sea-dokdo.txt)에 포함된다. [서체 정보](https://fonts.google.com/specimen/East+Sea+Dokdo)

## 메뉴 목재 질감

`src/assets/deck-timber.webp`는 내장 ImageGen으로 생성한 픽셀 아트 목재 텍스처다. 홈 간판과 상점, 장비, 설정 등 메뉴 화면에 같은 텍스처를 사용한다. 메뉴 글자와 상호작용은 HTML과 CSS로 구현한다.

> Use case: stylized-concept. Original antique timber texture for a pixel-art pirate game interface. Straight-on orthographic close view of six tightly joined horizontal planks from an old ship's dark walnut deck, filling every pixel to all four edges. Rich tobacco-brown and muted aged copper, subtle grain that runs horizontally, rubbed raised edges at seams, a few blackened knots, saltwear and small irregular cracks. The grain and seams are crisp hand-placed pixel-art clusters, sophisticated and naturalistic rather than cartoon. Flat indirect warm light, dark overall with low midtone contrast for cream lettering overlaid later. Keep planks continuous across the entire width. This is just a rectangular wood material plate with no scenery beyond the planks, no item frames, no letters, no symbols, no labels, no logo, no watermark.

## 직접 둘러볼 곳

| 사이트 | 무엇을 찾아보기 좋은지 | 바로 보기 |
| --- | --- | --- |
| itch.io | 여러 제작자의 해적·항해 그래픽을 미리보기로 비교한다. 손그림이 끌리면 `Hand-drawn` 태그로도 찾아본다. | [해적·탑다운](https://itch.io/game-assets/tag-pirates/tag-top-down) · [손그림 스프라이트](https://itch.io/game-assets/new-and-popular/free/tag-hand-drawn/tag-spritesheet) |
| CraftPix | 캐릭터, 배경, 지형 타일을 종류별로 둘러본다. 벡터풍과 픽셀풍을 나란히 보고 싶을 때 좋다. | [무료 2D 카탈로그](https://craftpix.net/freebies/) · [탑다운 벡터 모음](https://craftpix.net/sets/2d-top-down-defense-game-vector-assets/) |
| GameDev Market | 무료·유료 필터를 바꾸며 2D 배경, 캐릭터, 효과를 비교한다. | [2D 카탈로그](https://www.gamedevmarket.net/category/2d) |
| Freesound | `ocean waves loop`, `wood creak` 같은 분위기 소리를 들어본다. 파일별 사용 조건은 개별 페이지에서 확인한다. | [Freesound](https://freesound.org/) · [라이선스 안내](https://freesound.org/help/faq/#licenses) |

해적 팩으로 검색 범위를 좁히기 전에 `hand-drawn ocean tileset`, `stylized top-down sailing ship`, `pirate harbor tileset`을 따로 검색해 본다. 마음에 드는 미리보기를 발견하면 링크와 함께 무엇이 마음에 들었는지 한 줄을 남긴다. 예를 들어 “작게 봐도 배와 암초가 잘 구분된다”처럼 적으면 나중에 서로 다른 팩을 비교하기 쉽다.

## 적용 시점

첫 조작 실험은 화면 한 장과 임시 도형으로 진행한다. 그림과 사운드는 항해 한 판이 동작한 뒤 대표 장면 한 곳에 적용해 본다. 배와 바다를 함께 배치하고, 플레이 크기에서 배·위험 구역·항구가 읽히는지 확인한 뒤 사용할 리소스를 결정한다. [개발 로드맵](development-roadmap.md#개발-순서)

## 뱀서류 에셋 초안

이동하며 몰려오는 적을 피하고, 자동 공격으로 적을 처치해 첫 강화를 고르는 탑다운 전투를 가정한다. 첫 실험에서는 **조작 대상 하나, 적 한 종류, 공격 한 종류, 경험치 아이템 하나, 전장 한 화면**을 도형과 기본 UI로 만든다.

| 요소 | 첫 전투 실험 | 그림을 고를 때 볼 기준 |
| --- | --- | --- |
| 플레이어 | 이동 방향을 읽을 수 있는 도형 하나 | 선원이라면 실제 플레이 크기에서 보이는 실루엣과 걷기 동작, 배라면 회전할 때 분명하게 읽히는 뱃머리 |
| 적 무리 | 같은 적 도형을 여러 마리 배치 | 플레이어와 모양이 다르고, 작은 화면에서 적이 겹쳐도 접근 방향과 빈틈이 보이는지 |
| 공격과 피격 | 투사체나 부채꼴 하나와 짧은 피격 표시 | 이펙트가 보여 주는 범위와 실제 판정이 맞고, 공격 중에도 바로 옆의 적을 볼 수 있는지 |
| 경험치와 강화 | 작은 마름모와 텍스트로 된 강화 선택 | 바닥 장식과 구별되는 픽업 모양, 강화 효과를 한눈에 읽을 수 있는 아이콘과 설명 |
| 전장 | 단색 바닥이나 단순한 타일 한 장 | 배경 대비를 낮춰 플레이어, 적, 투사체, 경험치가 먼저 보이는지 |

### 조작 대상에 따라 달라지는 준비물

- **선원으로 싸우는 버전** — 선원 한 명과 적 한 종류의 이동 스프라이트부터 본다. 4방향 이동 애니메이션은 스프라이트를 붙일 때 검토한다. 전장은 선착장이나 선상 갑판처럼 한 장면을 고른다. `top-down pirate character`, `top-down dock tileset`, `top-down sea monster sprite`로 검색한다.
- **배로 싸우는 버전** — 배의 윗모습 한 장을 회전시켜 먼저 시험한다. 적 배나 바다 괴물 한 종류, 잔잔한 바다 타일을 후보로 본다. 물살과 포격 효과는 화면에 적과 투사체가 함께 보이는지 확인한 뒤 붙인다. `top-down ship sprite`, `stylized ocean tileset`, `2D cannon impact`로 검색한다.

캐릭터와 적은 시점과 화면에서의 크기가 비슷한 팩을 먼저 비교한다. 픽셀풍과 손그림풍은 실제 플레이 크기의 같은 장면에서 각각 비교해 본다. 여러 적과 공격 효과, 경험치가 동시에 뜬 순간에 플레이어 위치와 피할 길이 바로 보이는지를 기준으로 고른다. 에셋에 지출한다면 그 장면을 기준으로 플레이어 그림과 핵심 타격 효과부터 검토한다.

AI는 붉은 장미 깃발, 첫 강화 아이콘, 색상 시안을 만드는 데 활용할 수 있다. 반복되는 이동 프레임은 시점과 캐릭터 크기가 일관된 스프라이트 시트를 먼저 확인하고, 도입할 때 게임에서 실제 크기와 타이밍을 본다. [탑다운 캐릭터](https://itch.io/game-assets/tag-characters/tag-top-down) · [탑다운 몬스터](https://itch.io/game-assets/tag-monsters/tag-top-down) · [2D 효과를 찾을 수 있는 카탈로그](https://itch.io/game-assets/tag-effects)

## 채택한 리소스 기록

실제로 프로젝트에 파일을 넣을 때 아래 양식에 경로와 출처를 남긴다. 크레딧이나 라이선스 파일을 함께 배포해야 하는 경우, 표시할 위치도 적는다.

| 프로젝트 내 파일 경로 | 리소스와 제작자 | 원본 URL | 라이선스 | 변경·크레딧 메모 |
| --- | --- | --- | --- | --- |

