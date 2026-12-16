# 게임 리소스

[프로젝트 README](../README.md) · [게임 기획](game-design.md)

## 해적선 로비

[기존 해적선 로비 PNG](../src/assets/godot/backgrounds/lobby/pirate_ship_lobby.png), [배경 레이어 6장](../public/assets/backgrounds/lobby/layers)과 [캐릭터 활동 PNG 4장](../public/assets/characters/lobby)은 사용자가 제공했다. 별도 라이선스 정보는 전달받지 않았다. 원본은 비교용으로 유지한다. 실제 로비는 1280×720을 기준으로 별도 레이어를 그리고, 시설 이름표는 화면 위에 올린다. [로비 편집기 사용법](lobby-editor.md)을 참고한다.

[고양이 조작 캐릭터](../public/assets/characters/lobby/cat)는 사용자가 제공한 PNG를 사용한다. 대기와 좌우 걷기는 투명도가 같은 무손실 WebP로 변환했다. 각 시트는 1248×96이며 96×96 셀 13개를 갖는다. 좌우 시트의 첫 셀은 정면 대기와 같으므로 걷기에는 0 기준 1~12번을 쓴다. 대기와 수면은 0~12번을 쓴다. 네 시트의 발·몸 접지선은 셀의 위에서 91px 지점이다.

[창문 밖 비행 고래](../public/assets/backgrounds/lobby/environment/ancient_dragon_whale.webp)는 사용자가 제공한 PNG의 무손실 WebP 사본이다. 4032×96 시트에는 192×96 셀이 21개 있다. 정지 포즈인 첫 셀을 빼고 0 기준 1~20번을 8 FPS로 반복한다. 창 밖 이동은 약 20초이며 왼쪽 큰 창문 마스크 안에서만 표시된다.

## 자유항구 챕터

사용자가 제공한 배경 7장과 검사·경비병 스프라이트를 원본 해상도로 사용한다. 별도 라이선스 정보는 전달받지 않았다. [자유항구 에셋 및 미리보기 안내](chapter01-assets.md)에 연결 경로, 프레임 구성과 추가 제작 목록을 기록했다.

## 배경 음악

[Into the Uncharted Dark](../src/assets/audio/into-the-uncharted-dark.mp3)는 사용자가 게임에 적용하도록 제공한 48kHz 스테레오 PCM WAV를 변환한 곡이다. 웹 빌드에는 메뉴 재생 음량에 맞춰 6dB 낮춘 128kbps 스테레오 MP3를 사용한다. 타이틀과 갑판에서 들어가는 시설 메뉴에서 반복 재생된다. 타이틀의 음악 버튼과 설정의 전체 소리 항목이 재생을 제어한다. 별도 라이선스 정보는 전달받지 않았다.

[Our Ship, Our Home](../src/assets/audio/our-ship-our-home.mp3)은 사용자가 제공한 48kHz 스테레오 MP3를 변환한 갑판 전용곡이다. 타이틀 곡과 음량 차이를 줄이기 위해 원본보다 7.5dB 낮춘 128kbps 스테레오 MP3를 사용한다. 갑판에서 반복 재생하며 시설 메뉴나 전투에서 돌아오면 이전 위치에서 이어진다. 별도 라이선스 정보는 전달받지 않았다.

선장실의 배경음악 음량 슬라이더로 메뉴, 일반 전투, 보스 음악의 음량을 0–100%로 조절할 수 있다. 처음에는 100%이며 마지막에 선택한 음량을 현재 브라우저의 프로필에 저장한다. 전체 소리 스위치는 음악과 전투 효과음에 함께 적용한다. 배경음악 음량만 0%로 두면 효과음을 들으면서 플레이할 수 있다.

[Harbor of Chaos — Dawn of Adventure](../src/assets/audio/harbor-of-chaos-dawn-of-adventure.mp3)는 사용자가 제공한 48kHz 스테레오 PCM WAV를 변환한 일반 생존 전투용 BGM이다. 효과음을 듣기 쉽도록 원본보다 8dB 낮춘 128kbps 스테레오 MP3를 사용한다. 정식 전투와 같은 전장의 훈련에서 출항할 때 처음부터 재생하고 반복한다. 일시정지 시 멈추고 전투를 계속하면 같은 위치에서 이어진다. 별도 라이선스 정보는 전달받지 않았다.

[Harbor of Chaos — Admiral's Last Stand](../src/assets/audio/harbor-of-chaos-admirals-last-stand.mp3)는 사용자가 제공한 48kHz 스테레오 PCM WAV의 보스 BGM이다. 1탄 왕실 해군 요새의 마지막 보스인 경비대장이 실제로 등장할 때 일반 전투 곡에서 이 곡으로 전환한다. 훈련에서 경비대장을 소환해도 같은 곡을 사용한다. 웹 빌드에는 8dB 낮춘 128kbps 스테레오 MP3를 사용한다. 별도 라이선스 정보는 전달받지 않았다.

던전의 출항 준비에서는 타이틀 곡을 사용한다. 던전에 입장하면 일반 전투곡이 시작되어 방 사이 편성에도 이어진다. 간수장이 등장하면 보스곡으로 전환한다. 숨은 보스 전장도 보스곡을 사용한다. 던전 상단의 음악 메뉴와 선장실의 음량·음소거는 같은 설정을 쓴다. 일반 전투곡에는 Web Audio에서 최대 약 3dB를 더해 조용한 구간을 보완한다.

### 던전 전투 스프라이트 v2

[combat-atlas-v2.png](../src/assets/dungeon-rpg/characters/combat-atlas-v2.png)는 2026-12-09 내장 OpenAI ImageGen으로 만든 투명 PNG다. 프로젝트에 제공된 네 선원의 `battle.png`를 디자인 참고로 사용했다. 각 행은 이정훈, 임병건, 유찬미, 한경훈이며 열은 대기, 공격, 시전, 피격 포즈다.

생성 프롬프트는 네 선원의 기존 얼굴, 의상과 장비를 유지하고 우측을 보는 약간 높은 3/4 시점에서 자세별 픽셀 아트를 그리도록 지정했다. 따뜻한 횃불의 색과 차가운 그림자를 사용하고, 배경·바닥 그림자·효과·텍스트가 없는 투명 시트로 출력하도록 했다.

<details>
<summary>ImageGen 원본 프롬프트</summary>

Use case: stylized-concept.
Asset type: transparent 4-column by 4-row cutout sprite atlas for a playable original pixel-art dungeon auto battler. All cells exactly equal, clearly separated by fully transparent gutters. Render all 16 cells, four distinct original pirates with one pirate per row and four distinct poses per pirate. References in order are the four existing character designs by row, preserve each identity, hat/hair, face, clothing palette, proportions and signature tools. Row 1: dark-haired crimson sword captain, visible steel cutlass. Row 2: teal coat young summoner, round gold-trimmed hat, blue crystal staff. Row 3: red-haired crimson support musician in tricorne with tall pale feather, small lute. Row 4: imposing older gray-bearded heavy gunner, gold-trimmed dark officer coat, red crest, handheld short naval cannon. Columns across every row: ready stance, an active attack pose, spell/support pose, braced hit reaction. Every figure is shown in full with visible soles, battle-facing right in a 3/4 side view and a mildly elevated camera, never straight-on. Match the palette and style of the references: sophisticated finely hand-clustered 32-bit RPG pixel art, ~75 design pixels tall when downsampled, natural human proportions with restrained stylization, credible fabric and metal shading, dark burgundy midtones and amber torch highlights with cool blue shadow. Make faces and equipped items readable at small size. Frame around each entire sprite with generous transparent breathing room, keep all four poses aligned to a consistent foot baseline within each row, no artwork in the gutters. Output on genuinely transparent background, characters only. No scene, independent ground shadow, glow, particles, slash trails, typography, grid lines, logos, labels, UI, black fill, extra figures, no touching between sprites.

</details>

## 타이틀 화면 배경

`src/assets/title-harbor.webp`는 내장 ImageGen으로 생성한 16:9 원본 항구 일러스트다. 타이틀과 메뉴는 페이지에서 렌더링한다.

> Use case: stylized-concept. Create an original 16:9 full-bleed pixel-art pirate game menu backdrop, no interface and no text. View from a high bluff overlooking a Caribbean-inspired rocky harbor at dusk: silhouetted palms and dock lanterns at the far left, an original dark three-masted ship with crimson sails and a tiny rose emblem in the right third, teal waves, a band of muted amber light at the horizon, and volcanic cliffs in shadow. Keep the center from top through bottom comparatively dark and quiet so a centered game emblem and a stack of real HTML buttons can be placed on top. Deep indigo and marine teal, garnet accents, old gold highlights. Refined 32-bit pixel art with clearly visible hand-placed clusters, crisp stepped contours, and atmospheric layers. Distinct original landscape, no characters, no existing game artwork, no logos, no type, no borders, no watermark.

게임의 메뉴, 제목, 전투 HUD와 지도에는 Galmuri11 Regular와 Bold를 사용한다. [공식 배포](https://github.com/quiple/galmuri) · [SIL OFL 1.1 원문](../public/licenses/galmuri.txt)

## 메뉴 목재 질감

공통 패널, 버튼, 입력 컨트롤은 사용자가 제공한 [픽셀 UI 원본과 분리 PNG](../UI_STYLE_GUIDE.md#원본과-분리-파일)를 사용한다.

`src/assets/deck-timber.webp`는 내장 ImageGen으로 생성한 픽셀 아트 목재 텍스처다. 홈 간판과 상점, 장비, 설정 등 메뉴 화면에 같은 텍스처를 사용한다. 메뉴 글자와 상호작용은 HTML과 CSS로 구현한다.

> Use case: stylized-concept. Original antique timber texture for a pixel-art pirate game interface. Straight-on orthographic close view of six tightly joined horizontal planks from an old ship's dark walnut deck, filling every pixel to all four edges. Rich tobacco-brown and muted aged copper, subtle grain that runs horizontally, rubbed raised edges at seams, a few blackened knots, saltwear and small irregular cracks. The grain and seams are crisp hand-placed pixel-art clusters, sophisticated and naturalistic rather than cartoon. Flat indirect warm light, dark overall with low midtone contrast for cream lettering overlaid later. Keep planks continuous across the entire width. This is just a rectangular wood material plate with no scenery beyond the planks, no item frames, no letters, no symbols, no labels, no logo, no watermark.

## 해적선 갑판 배경 시안

`docs/design-reference/ship-interior-concept.png`는 갑판 메뉴의 기존 카드형 방 그림을 교체하기 위해 OpenAI ImageGen으로 만든 배경이다. 현재는 Canvas 2D 위에 선원, 방 이름과 상호작용 표시를 겹친다. 이미지에는 글자나 메뉴 동작이 포함되지 않는다.

- 출처: OpenAI ImageGen, 2026-12-04 생성. 프로젝트의 갑판 스크린샷을 배치 참고 이미지로 사용했다.
- 용도: 갑판 메뉴 배경 시제품. 항해실·훈련실·무기고·보급실·선장실·항해 일지 소품과 통로가 있는 탑다운 선박 내부.
- 관리: AI 생성 시안이며, 게임 내 실제 크기에서 선원과 방 표시가 읽히는지 확인한 뒤 필요하면 픽셀 아트 리소스로 교체한다.

## 픽셀 에셋 전달 규격

전투 스프라이트는 **투명 배경의 원본 크기 `.png`**를 기본으로 한다. 애니메이션은 동일한 크기의 프레임을 왼쪽부터 순서대로 붙인 PNG 한 장으로 받으면 된다. 프레임 사이 간격이나 바깥 여백이 있다면 각각 픽셀 단위로 적는다. 캐릭터의 발 위치는 프레임마다 같은 기준에 맞추고, 색과 실루엣은 원본 픽셀 크기에서 확인한다.

| 에셋 | 프레임 또는 낱장 | 전달 파일과 배치 |
| --- | --- | --- |
| 기본 선원 전투 스프라이트 | 32×40px | 선원당 96×40px PNG 한 장. 기본 자세, 왼발, 오른발 순서로 3칸. 기본 걷기는 `0 → 1 → 0 → 2`를 초당 10프레임으로 반복한다. 이정훈의 적용 규격은 아래에 기록되어 있다. |
| 적 전투 스프라이트 | 32×32px | 일반 보행 2칸 다음에 대응하는 피격 보행 2칸을 둔다. 광대 보스는 장갑과 장화를 각각 분리한 상태의 4칸을 추가로 사용한다. |
| 선원 초상화 | 64×64px | 선원당 PNG 한 장. 캐릭터 선택에서 사용한다. |
| 전장 픽업 | 24×24px | 종류별 PNG 한 장. 경험치 보석, 금화, 장비 상자, 식량, 자석 나침반, 화약통. |
| 초원 바닥 | 256×256px 반복 텍스처 | 투명한 바닥 질감과 풀 장식 PNG를 바탕색 위에 겹친다. 네 변이 이어지는 정사각형 파일을 사용한다. |
| 공격·피격 이펙트 | 새 에셋은 64×64px부터 검토 | 투명 PNG 시트에 시작·최대 범위·소멸이 읽히는 4–8프레임을 권장한다. 현재 전투의 실제 공격 범위에 맞춰 표시 크기를 조정한다. |

기본 규격과 다른 시트도 프레임의 **너비·높이, 개수와 순서, 방향, 프레임 간격, 바깥 여백, 초당 프레임 수 또는 프레임별 시간**을 알려주면 적용할 수 있다. 불규칙하게 묶은 텍스처 아틀라스라면 `.png`와 프레임 이름·좌표가 든 `.json`을 함께 전달한다. 수정 가능한 `.aseprite` 원본이 있으면 함께 보관한다. 외부 에셋에는 출처 링크와 이용 조건을 붙인다.

### 선장 이정훈 적용 파일

사용자가 제공한 PNG 원본을 `src/assets/captain/`에 보관한다. 네 시트의 프레임은 모두 48×48px이다.

| 파일 | 적용 위치 |
| --- | --- |
| `poses.png` (캐릭터 디자인) | 첫 프레임의 얼굴과 상반신을 선원 선택 화면의 초상화에 사용한다. |
| [walk](../src/assets/captain/walk/) (이동) | 사용자가 제공한 상·하·좌·좌상·좌하의 48×48px 17프레임 시트를 사용한다. 오른쪽 세 방향은 대응하는 왼쪽 시트를 좌우 반전한다. 조준과 독립적으로 이동 방향을 고르고, 멈추면 마지막 이동 방향의 첫 프레임을 보여준다. |
| `turnaround.png` (캐릭터 360도) | 이동 시트를 불러오지 못했을 때 대체 자세로 쓴다. 회색 배경 `#808080`은 로드 시 투명 처리한다. |
| `slash.png` (캐릭터 베기 모션) | 좌우로 베는 순간에 5–16번 프레임 중 타격과 후속 자세에 해당하는 8장을 골라 재생한다. 실제 공격 범위는 전투 이펙트로 표시한다. |
| `roar.png` (캐릭터 함성 모션) | 스테이지 클리어 결과에서 17프레임을 한 차례 재생한다. 전투 효과 줄이기 또는 모션 감소를 사용하면 마지막 프레임을 표시한다. |

### PixelLab 전장 에셋

사용자가 이 게임에 적용하도록 제공한 PixelLab 출력 원본을 `src/assets/pixellab/`에 보관한다. 제공 파일은 모두 투명 배경의 256×256px PNG다.

| 게임 파일 | 제공 파일 | 적용 위치 |
| --- | --- | --- |
| `meadow-ground.png` | `배경/배경1.png` | 초원 리뉴얼 이전의 보존 원본 |
| `meadow-details.png` | `배경/배경1-1.png` | 초원 리뉴얼 이전의 보존 원본 |
| `captain-sweep.png` | `이정훈/검격/`의 검격 PNG | 이정훈의 기본 검격. 낱장 이미지의 투명 여백을 프레임에서 줄이고 조준 방향과 현재 범위에 맞춰 그린다. |
| `enemy-hit.png` | `몬스터/피격.png` | 피해를 받은 적과 쓰러지는 적의 위치에 나타나는 짧은 타격 불꽃 |

적의 흰 피격 실루엣은 전투용 픽셀 스프라이트에서 생성한다. 전투 효과 줄이기 설정에서는 검격의 얇은 범위 표시와 적의 색이 있는 피격 프레임을 사용한다. 피격음은 프로젝트의 [음향 코드](../src/game/sound.ts)에서 Web Audio로 직접 합성하며, 한꺼번에 여러 번 맞으면 짧은 팝 소리 2~3개로 묶는다.

### 1탄 초원 지형과 소품

사용자가 적용용으로 제공한 `crimson_rose_foggy_meadow.zip`의 타일·소품·아틀라스를 [1탄 전장 에셋 폴더](../src/assets/stages/meadow/world/)에 보관한다. `meadow_assets`에서 전달받은 장식과 구조물 시트의 일부도 함께 사용한다. 별도 이용 조건은 전달받지 않았다. 출처, 실제 사용하는 프레임, 규격과 후속 제작 항목은 [월드 구현 기록](stage-01-world.md#실제-에셋)과 [에셋 요청서](ASSET_REQUESTS.md)에 기록한다.

### 1탄 잡역병과 훈련병

사용자가 제공한 `RRP-Charcter/1탄몬스터`의 PNG 원본 두 장을 [1탄 몬스터 에셋](../src/assets/stages/meadow/enemies/)에 보관한다. 각 보드에서 대기, 걷기와 공격의 8방향 프레임과 쓰러진 자세를 잘라 사용한다. 설명, 테두리, 프레임 바깥의 배경색은 게임에서 제거한다. 별도 이용 조건은 전달받지 않았다.

### 경비대장

사용자가 경비대장 보스용으로 첨부한 투명 PNG 원본 두 장을 사용한다. 외부 배포에 대한 별도 라이선스는 전달받지 않았다. 시트의 프레임 간격이 일정하지 않아 게임에서 프레임별 사각형과 발 위치를 지정한다. 에셋은 1탄 입장 시 로드한다.

| 게임 파일 | 적용 위치 |
| --- | --- |
| [motion.png](../src/assets/guard-captain/motion.png) | 정면·후면·측면·대각선의 걷기 4프레임과 공격 자세 7프레임을 사용한다. 추적 방향과 공격 예고 방향에 맞춰 자세를 선택한다. |
| [attacks.png](../src/assets/guard-captain/attacks.png) | 참격 궤적, 돌진, 내려찍기, 집결의 발동 효과를 표시한다. |

### 타이틀·갑판·항해실

사용자가 화면별로 첨부한 1672×941px 일러스트 3장을 [도입 화면 에셋](../src/assets/arrival/)에 WebP로 보관한다. `title.webp`는 첫 화면과 세로 화면의 분리 구도, `deck.webp`는 캐릭터가 걸어 다니는 갑판, `chart-room.webp`는 항해실 분위기와 스테이지 지도에 사용한다. 갑판의 방 표식, 선택 가능한 선원과 지도 표식, 출항은 실제 UI에 연결한다. 별도 라이선스 정보는 전달받지 않았다.

타이틀의 랜턴 5개, 선실 창문 6개와 수면 반사는 `title.webp`의 1672×941 원본 픽셀 위치에 맞춘 CSS 레이어다. PC와 모바일은 같은 원본 좌표를 각각의 화면 크기와 잘림에 맞춰 표시한다. 독립 발광 이미지가 생기면 해당 레이어의 `--light-texture`에 투명 이미지 URL을 지정하고 원본 좌표와 폭·높이만 맞춘다. 원본에 들어 있는 시작 문구는 부분 음영을 움직여 밝기를 바꾸고, 모바일에서는 터치 안내의 밝기를 바꾼다. 모션 줄이기를 켜거나 타이틀을 벗어나면 애니메이션이 멈춘다.

갑판 중앙 선장과 시설 표식은 사용자가 첨부한 PNG를 바탕으로 ImageGen 이미지 편집을 거쳐 WebP로 적용했다. 사용자 제공 PNG에는 별도 라이선스 정보가 전달되지 않았다.

| 에셋 | 편집 요청과 적용 위치 |
| --- | --- |
| [deck-captain.webp](../src/assets/arrival/deck-captain.webp) | 장미 장식 해적 선장의 정면 포즈, 색과 픽셀 윤곽을 유지하고 흰 배경만 투명 처리. 붉은 카펫 위의 고정 인물 스프라이트. |
| [deck-carpet.webp](../src/assets/arrival/deck-carpet.webp) | 중앙 인물과 그림자 자리를 주변 카펫 무늬로 복원. `deck.webp`의 중앙 일부에 합성. |
| [facility-sign.webp](../src/assets/arrival/facility-sign.webp) | 버튼 시트 왼쪽 위의 장미, 밧줄, 금색 화살촉과 비율을 유지하고 시설 이름 글자만 삭제. 화면 밖 시설의 방향 표식에 공용으로 사용한다. 시설이 시야에 들어오면 그 위치에 시설명만 표시한다. |

화면 가장자리의 시설명은 가로 표지판 안에 배치한다. 좌우 안내는 장미 화살표를 사용하고, 상하 안내는 같은 에셋의 가로 면에 위아래 방향을 표시한다.

### 패시브 강화 아이콘

사용자가 제공한 픽셀 아트 장비 아이콘 PNG를 내장 ImageGen으로 편집해 체크무늬를 투명 처리했다. [passive-upgrades.webp](../src/assets/passive-upgrades.webp)는 96×96px 프레임 8개로 구성한 384×192px 스프라이트 시트다. 위 행은 이동 속도·공격력·기본 공격 쿨타임·기본 공격 범위, 아래 행은 최대 체력·방어력·수집 반경·경험치 순이다. 레벨업과 보물 상자의 공통 강화 카드가 이 시트를 사용한다. 별도 라이선스 정보는 전달받지 않았다.

> Precise background extraction for a production pixel-art UI sprite sheet. Remove only the baked light gray and white checkerboard background, including checkerboard holes between icon details, to true alpha transparency. Keep the existing artwork, colors, pixel outlines, and eight separate icons at the same positions in an uncropped wide 2:1 canvas, arranged in two rows and four columns. Top left to right: brown boot with teal wind, gold cutlass with red cloth and glints, brown fingerless glove with speed lines, teal crashing wave with curved gold trails. Bottom left to right: red first-aid bag with bottle and bandage, black-and-red officer coat with rose, brass compass with sparkle, brown anchor logbook with gold upgrade arrows. Preserve highlights, gaps, silhouettes and clear gutters, particularly the wind swirls, speed lines, wave foam, and gold upgrade arrows. No text, frames, shadows, new details or added artwork. Do not rearrange, merge, crop or redraw the icons. Output one genuinely transparent sheet.

### 무기 아이콘

사용자가 제공한 256×256px 투명 PNG [원본 시트](../src/assets/weapons/weapon-1.png)에서 무기 10종을 분리했다. 별도 라이선스 정보는 전달받지 않았다. [개별 PNG](../src/assets/weapons/icons/)는 원본의 픽셀 크기와 색, 무기에 딸린 불꽃·연기·밧줄을 유지한다.

| 분류 | 아이콘 |
| --- | --- |
| 검 | 해적 커틀러스, 넓은 날 대검, 금장 세검 |
| 총기 | 부싯돌 권총, 나팔총 |
| 창·작살 | 밧줄 작살, 붉은 깃창 |
| 도끼 | 해적 도끼 |
| 갈고리 | 갈고리 |
| 폭발물 | 해골 화약 폭탄 |

[무기 아이콘 목록](../src/assets/weapons/catalog.json)에 아이콘의 고유 ID, 분류, 표시 이름, 개별 파일 경로, 원본 시트에서의 좌표와 크기를 기록한다. `sourceBounds`는 원본 왼쪽 위에서 시작하는 픽셀 좌표다. 서로 기울어진 무기의 외곽 사각형이 겹치므로 UI에서는 `file`의 개별 PNG를 사용한다. `attackKind`는 현재 기본 공격에 연결할 수 있는 후보로, 커틀러스·대검은 `sword`, 부싯돌 권총은 `pistol`이다. 장검·단검·총의 실제 공격 규칙은 [장비 정의](../src/game/equipment.ts)에서 관리한다. 이번 변경은 아이콘과 분류표를 추가하는 범위다.

### 선택 카드 프레임

사용자가 제공한 ‘판타지 황금빛 픽셀 UI 장식 세트’ PNG에서 큰 카드와 작은 슬롯의 기본·발광 상태, 장미 제목 리본을 분리해 투명 WebP로 저장했다. 레벨업·보물 상자에서 선택 후보를 표시하고, 상점과 장비 보관함의 항목 테두리에도 같은 그림을 쓴다. 별도 라이선스 정보는 전달받지 않았다. [선택 UI 에셋](../src/assets/choice-ui/)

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

- **선원으로 싸우는 버전** — 선원 한 명의 옆모습 걷기 스프라이트와 적 한 종류의 이동 스프라이트부터 본다. 전장은 선착장이나 선상 갑판처럼 한 장면을 고른다. `top-down pirate character`, `top-down dock tileset`, `top-down sea monster sprite`로 검색한다.
- **배로 싸우는 버전** — 배의 윗모습 한 장을 회전시켜 먼저 시험한다. 적 배나 바다 괴물 한 종류, 잔잔한 바다 타일을 후보로 본다. 물살과 포격 효과는 화면에 적과 투사체가 함께 보이는지 확인한 뒤 붙인다. `top-down ship sprite`, `stylized ocean tileset`, `2D cannon impact`로 검색한다.

캐릭터와 적은 시점과 화면에서의 크기가 비슷한 팩을 먼저 비교한다. 픽셀풍과 손그림풍은 실제 플레이 크기의 같은 장면에서 각각 비교해 본다. 여러 적과 공격 효과, 경험치가 동시에 뜬 순간에 플레이어 위치와 피할 길이 바로 보이는지를 기준으로 고른다. 에셋에 지출한다면 그 장면을 기준으로 플레이어 그림과 핵심 타격 효과부터 검토한다.

AI는 붉은 장미 깃발, 첫 강화 아이콘, 색상 시안을 만드는 데 활용할 수 있다. 반복되는 이동 프레임은 시점과 캐릭터 크기가 일관된 스프라이트 시트를 먼저 확인하고, 도입할 때 게임에서 실제 크기와 타이밍을 본다. [탑다운 캐릭터](https://itch.io/game-assets/tag-characters/tag-top-down) · [탑다운 몬스터](https://itch.io/game-assets/tag-monsters/tag-top-down) · [2D 효과를 찾을 수 있는 카탈로그](https://itch.io/game-assets/tag-effects)

## 채택한 리소스 기록

실제로 프로젝트에 파일을 넣을 때 아래 양식에 경로와 출처를 남긴다. 크레딧이나 라이선스 파일을 함께 배포해야 하는 경우, 표시할 위치도 적는다.

| 프로젝트 내 파일 경로 | 리소스와 제작자 | 원본 URL | 라이선스 | 변경·크레딧 메모 |
| --- | --- | --- | --- | --- |

