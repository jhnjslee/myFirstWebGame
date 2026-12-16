# 붉은장미해적단 공통 픽셀 UI

## 원본과 분리 파일

[원본 스프라이트 시트](src/assets/pirate-ui/sprite-sheet.png)는 사용자가 게임의 공통 UI에 적용하도록 제공한 1536×1024 RGBA PNG다. 원본을 그대로 보존한다. 게임은 [분리된 PNG](src/assets/pirate-ui/)를 사용한다. 공개 배포에 관한 별도 라이선스 문구는 제공되지 않았다.

부품별 탐색 영역에서 알파가 96 이상인 가장 큰 8방향 연결 영역을 선택했다. 선택 영역의 실제 경계에 맞춰 자르고, 저알파 배경을 투명하게 만들었다. 해상도를 바꾸지 않았으며 보존한 픽셀의 RGBA 값은 원본과 일치한다. 좌표는 원본 왼쪽 위를 기준으로 한 `x, y`이며 크기는 `너비 × 높이`다. Slice 값은 분리된 파일 기준 `위 오른쪽 아래 왼쪽` 순서의 원본 픽셀 수다.

| PNG | 원본 좌표 | 해상도 | Slice | 사용처 |
| --- | --- | --- | --- | --- |
| `panel_frame` | 28, 24 | 463×422 | `94 90 90 90` | 주요 팝업, 목재 정보 패널 |
| `panel_parchment` | 529, 50 | 434×383 | `59 58 56 58` | 설정, 캐릭터·아이템 설명, 도구 설명 |
| `panel_title` | 980, 146 | 549×180 | `48 116 44 119` 또는 `0 116 0 119` | 여러 줄 제목은 9-Slice, 한 줄 제목은 3-Slice |
| `button_normal` | 78, 500 | 470×145 | `39 53 39 53` 또는 `0 53 0 53` | 보조 행동, 가로 탭 |
| `button_primary` | 635, 504 | 468×141 | `36 52 38 52` | 출항, 확정, 보상 획득 |
| `button_close` | 1220, 486 | 164×165 | 전체 이미지 | X 아이콘 닫기 |
| `slider_track` | 75, 728 | 515×66 | `0 37 0 39` | 수치 입력의 빈 트랙 |
| `slider_fill` | 668, 731 | 488×61 | `0 32 0 35` | 현재 수치에 맞춰 보이는 금색 채움 |
| `slider_thumb` | 1264, 701 | 114×116 | 전체 이미지 | 슬라이더 손잡이 |
| `checkbox_off` | 235, 863 | 131×133 | 전체 이미지 | 체크 해제 |
| `checkbox_on` | 570, 863 | 134×133 | 전체 이미지 | 체크 선택 |
| `toggle_switch` | 903, 870 | 319×126 | 전체 이미지 | 오른쪽 손잡이는 켜짐. 좌우 반전과 채도 조절로 꺼짐 표시 |

## 컴포넌트와 렌더링

스킨과 Slice 값은 [src/pirate-ui.css](src/pirate-ui.css), 입력과 도구 설명 연결은 [src/pirate-ui.ts](src/pirate-ui.ts)에 있다. 현재 화면의 DOM 요소에 다음 클래스를 적용한다. 기존 화면에서 같은 역할을 하던 선택자도 공통 스킨을 읽는다.

| 역할 | 사용 방법 |
| --- | --- |
| PirateModal | 주요 팝업에 `.pirate-modal`을 사용한다. 이미 모달에 쓰는 `showModal()`, 닫기 이벤트와 초점 처리를 유지한다. |
| PiratePanel | 목재 패널에 `.pirate-panel`, 설정·설명 같은 내부 문서 영역에 `.pirate-parchment`를 사용한다. |
| PirateTitle | 텍스트 제목에 `.pirate-title`을 사용한다. 텍스트는 실제 제목 요소에 둔다. |
| PirateButton | 네이티브 `button`에 `.pirate-button`을 사용한다. 강조와 닫기는 `data-pirate-button="primary"` 또는 `"close"`를 지정한다. 그림만 표시하는 닫기에는 `aria-label`을 준다. |
| PirateSlider | 기존 `input[type=range]`를 유지한다. 동적으로 만든 컨테이너에는 `preparePirateSliders(container)`를 호출한다. 코드에서 값을 변경한 뒤에는 `syncPirateSlider(input)`으로 채움 길이를 맞춘다. |
| PirateCheckbox | 네이티브 체크 입력에 `.pirate-checkbox`를 사용하고 `label`에 연결한다. |
| PirateToggle | 같은 네이티브 체크 입력에 `.pirate-toggle`을 사용한다. `checked`가 손잡이 방향을 정한다. |
| PirateTooltip | 카드와 스킬은 기존 `title` 문구를 공유한다. 다른 조작 요소는 `data-pirate-tooltip`과 `title`을 제공한다. 포인터와 키보드 초점은 하나의 도구 설명을 공유한다. |
| PirateDialog | 확인·경고와 취소를 담는 `dialog`에 `.pirate-dialog`를 사용한다. 확정은 붉은 버튼, 취소는 목재 버튼을 사용한다. |

목재와 양피지는 CSS `border-image` 9-Slice로 모서리를 보존한다. 높이가 고정된 탭, 한 줄 제목, 슬라이더 트랙은 위아래 Slice가 0인 3-Slice를 사용한다. 금색 채움은 트랙과 함께 늘어나며 현재 값 만큼만 `clip-path`로 표시된다. 닫기, 체크박스, 손잡이는 `contain`과 원본 종횡비를 사용한다. 스프라이트에는 `image-rendering: pixelated`를 적용한다. 도구 설명 좌표는 CSS 픽셀로 반올림한다. 사용자 입력과 화면 크기가 허용하는 범위에서 이미지 경계를 픽셀에 맞춘다.

## 글꼴과 타이포그래피

게임의 공식 UI 글꼴은 로컬 자산인 Galmuri11이다. Regular는 [Galmuri11.woff2](src/assets/fonts/Galmuri/Galmuri11.woff2), Bold는 [Galmuri11-Bold.woff2](src/assets/fonts/Galmuri/Galmuri11-Bold.woff2)이며, CSS에서는 각각 굵기 400과 700으로 등록한다. Galmuri11의 기준 크기는 12px(9pt)다. [공식 배포 저장소](https://github.com/quiple/galmuri)에서 규격을 확인했다. [SIL Open Font License 원문](public/licenses/galmuri.txt)을 함께 배포한다. 새 폰트를 내려받거나 파일을 변환하지 않는다.

`--font` 토큰을 DOM 전체에 적용한다. `font-synthesis: none`을 유지하고 400·700 이외 굵기는 가장 가까운 실제 파일로 매핑한다. 앱은 Regular와 Bold의 한글·영문 글리프를 로드한 뒤 화면을 표시한다. 로드에 실패하면 시스템 글꼴 fallback을 사용하고 Typography Studio에 상태를 알린다. 한국어·영어 전환은 기존 게임 언어 설정을 사용하며 두 언어 모두 같은 Galmuri 파일을 사용한다.

Typography 역할 토큰의 기본 크기는 넓은 화면 / 작은 화면 순서다. 작은 값은 뷰포트 너비 640px 이하 또는 높이 480px 이하에서 사용한다. 전체 크기 배율을 적용한 뒤 픽셀 크기를 반올림해 분수 크기를 피한다.

| 역할 토큰 | 크기(px) | 굵기 |
| --- | ---: | ---: |
| `GAME_TITLE` | 48 / 36 | 700 |
| `BOSS_TITLE` | 36 / 28 | 700 |
| `SCREEN_TITLE` | 26 / 22 | 700 |
| `STAGE_NAME` | 24 / 20 | 700 |
| `MODAL_TITLE` | 22 / 20 | 700 |
| `SECTION_TITLE` | 19 / 18 | 700 |
| `NAVIGATION` | 15 / 14 | 400 |
| `BUTTON` | 16 / 15 | 400 |
| `CHARACTER_NAME` | 18 / 16 | 700 |
| `SKILL_NAME` | 17 / 16 | 700 |
| `ITEM_NAME` | 16 / 15 | 700 |
| `BODY` | 15 / 14 | 400 |
| `CAPTION` | 13 / 12 | 400 |
| `STAT_LABEL` | 13 / 12 | 400 |
| `STAT_VALUE` | 15 / 14 | 400 |
| `HUD` | 14 / 12 | 400 |
| `DAMAGE` | 20 / 18 | 700 |
| `CRITICAL` | 28 / 24 | 700 |

기본 자간은 0px로 두어 Galmuri의 글자 간격을 보존한다. 제목 행간은 1.25–1.3, 메뉴는 1.3, 본문은 1.6, 보조 설명은 1.5, 능력치·전투 HUD는 1.3–1.4다. 제목·일반 UI에는 그림자와 외곽선을 기본 적용하지 않는다. 전투 데미지 숫자에는 1px 외곽선만 허용한다.

목재 위 제목은 `#FFE1A8`, 본문은 `#F0D9B5`, 보조 설명은 `#C1A782`, 활성 메뉴와 강조는 `#F4CE73`를 사용한다. 양피지 위 제목은 `#503522`, 본문은 `#5C402B`, 보조 설명은 `#79583A`, 강조는 `#963226`를 사용한다. 전투 숫자는 일반 `#F2E8D5`, 치명타 `#FFBD58`, 회복 `#7EBD83`, 경고 `#D05B50`다. 장비 희귀도 색상은 유지한다.

역할 정의와 기본값은 [src/typography/settings.ts](src/typography/settings.ts), DOM·Canvas 적용은 [Typography Preview](src/typography/preview.ts)와 [src/typography.ts](src/typography.ts), 테스트 패널은 [Typography Studio](src/typography/studio.ts)에 있다. 개발 모드에서 F8로 역할별 설정을 미리 보고 저장·초기화·JSON 가져오기·내보내기를 할 수 있다. 스프라이트에는 기존처럼 `image-rendering: pixelated`를 쓴다. 텍스트에는 이를 적용하지 않는다.

## 색상과 화면 구성

- 목재와 양피지의 색상 토큰은 위의 배경별 대비 규칙을 따른다.
- 호버, 선택, 누름, 비활성은 공통 에셋의 밝기와 채도, 1px 위치 변화로 표시한다. 키보드 초점도 보이게 한다.
- 화면마다 필요한 부품만 쓴다. 큰 프레임은 팝업과 독립적인 정보 영역에, 작은 프레임은 제목과 버튼에 쓴다. 레이블과 의미를 반복하는 아이콘, 같은 정보를 두 번 보여 주는 사이드바는 줄인다.
- 전투 스프라이트, 카드 일러스트와 갑판 시설 표식의 이미지는 그대로 사용한다. Canvas와 Phaser의 전투 상태는 기존 DOM HUD나 메뉴에서 읽는다.

## 신규 UI 작업

기존 역할의 스킨이나 컴포넌트가 있는지 먼저 확인한다. 동일한 역할에 새로운 PNG나 별도 테두리 스타일을 추가하기 전에 공통 클래스를 적용한다. 새 UI는 데스크톱과 작은 가로 화면에서 글자가 프레임 안에 들어오는지, 키보드 초점과 터치, 눌림과 비활성 상태가 읽히는지 확인한다.

## 원정 화면

- 항해실 배경에는 배, 카드, 버튼이 그려진 일러스트를 쓰지 않는다. 구역 미리보기는 dungeonSceneFor가 고른 실제 장면을 사용한다.
- 팝업이 너비를 소유한다. 목록과 카드 열에는 min-width: 0 및 내부 스크롤을 적용한다. 전리품·선원 선택은 콘텐츠 높이까지만 연다.
- 기본과 연계 슬롯은 목재와 청색으로 구분하고, 결과와 현재 선택에 금색을 사용한다. 신규 레시피나 등급은 UI에서 만들지 않는다.
- 가로 568×320에서도 네 명의 체력과 쿨타임을 확인한다. 개발용 F8, 전투 중 F9는 출시 빌드에서 제외한다.
