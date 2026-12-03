# 기술 구성

[프로젝트 README](../README.md) · [게임 기획](game-design.md) · [개발 로드맵과 품질 기준](development-roadmap.md)

## 브라우저 전투 테스트

현재 프로토타입은 **TypeScript + Phaser 4 + Vite**를 사용한다. Phaser는 전장의 카메라, 픽셀 스프라이트, 전투 이펙트를 그린다. 메뉴와 저장 데이터는 기존 브라우저 UI와 TypeScript 로직에서 관리한다.

| 도구 | 맡길 일 |
| --- | --- |
| TypeScript | 전투, 경험치, 금화, 스테이지 종료 같은 규칙과 상태를 표현한다. [TypeScript 핸드북](https://www.typescriptlang.org/docs/handbook/2/basic-types.html) |
| Phaser 4.2.1 | 전투 Scene의 프레임 갱신, 선원을 추적하는 카메라, 초원 타일 반복, 스프라이트 애니메이션과 전투 효과를 맡는다. [Phaser 릴리스](https://phaser.io/download/release/v4.2.1) · [카메라](https://docs.phaser.io/phaser/concepts/cameras) |
| HTML과 CSS | 홈, 상점, 설정, 스테이지·선원 선택, HUD, 강화 카드와 엔딩을 표시한다. |
| Vite | 로컬 개발 서버를 열고 브라우저에 배포할 파일을 빌드한다. [Vite 시작 가이드](https://vite.dev/guide/) |

## 폴더 구조

저장소 루트에 게임 앱 하나를 둔다.

```text
README.md
docs/                       기획, 로드맵, 기술 구성, AI 작업 가이드
index.html                  선원 선택과 전투 화면의 기본 요소
CrimsonRose-Crew-logo.png   메인 화면 문장
package.json                의존성 및 개발·빌드 명령
tsconfig.json               TypeScript 설정
src/
├── main.ts                 선원 선택, 입력, 전투 실행, HUD와 대화상자
├── menu-input.ts           메뉴 키 입력과 목록 갱신 시 포커스 유지
├── ship-ui.ts              해적선 캔버스, 이동 입력과 상호작용
├── equipment-ui.ts         상점 장비, 보관함, 전투 결과 장비 표시
├── style.css               페이지와 버튼의 스타일
└── game/
    ├── characters.ts       선원별 기본 스탯과 능력 설명
    ├── survival.ts         전투, 경험치, 무작위 강화와 판 종료
    ├── stages.ts           스테이지 설정과 해금 조건
    ├── world.ts            생존 전장 구역 생성, 회수와 장애물 충돌
    ├── ship.ts             선실·문 배치, 이동 경로와 벽 충돌
    ├── guardian.ts         숨은 보스의 체력 구간, 패턴과 투사체
    ├── guard-captain.ts    1탄 마지막 보스의 공격 판정과 증원
    ├── guard-captain-art.ts 경비대장 원본 시트의 프레임 좌표와 로딩
    ├── jester.ts           1탄 중간 보스의 분리 공격
    ├── special-attacks.ts  특수공격의 보상 규칙과 전투 효과
    ├── profile.ts          지갑, 영구 강화, 장비 및 설정 저장
    ├── equipment.ts        장비 카탈로그, 세트 효과와 스테이지별 드롭 규칙
    ├── enemies.ts          적 유형별 능력치와 출현 시간표
    ├── field-items.ts      전장 소모품 이름과 효과 표시 정보
    ├── battle-scene.ts     Phaser 전장, 카메라, 액터와 전투 효과
    ├── pixel-art.ts        선택 화면 초상화와 전장 스프라이트 텍스처
    └── sound.ts            획득, 레벨업과 결과 효과음
```

`BattleScene`은 Phaser에서 받은 경과 시간으로 `main.ts`의 전투 갱신을 실행한다. `survival.ts`가 갱신한 상태를 Phaser의 액터와 HTML HUD가 함께 읽는다. 강화와 상자 보상 선택 중에는 공격, 이동, 타이머와 걷기 애니메이션이 멈춘다. 전투 모듈과 Phaser는 첫 전투 시작 시 로드되며 씬과 에셋이 준비될 때까지 로딩 안내를 띄운다.

해적선은 Canvas 2D에 방과 복도를 그린다. 이동과 문 통과는 `ship.ts`에서 판정하며 각 방의 상호작용 지점에서 해당 화면을 연다. 연습 전투는 정식 전투의 충돌과 보스 패턴을 사용하고 자동 출현과 프로필 보상 처리를 건너뛴다.

전장은 브라우저의 동적 뷰포트 높이를 채운다. Phaser의 `RESIZE` 모드가 전장 요소의 크기에 맞춰 캔버스와 카메라를 조정한다. 화면 비율이 바뀌면 지형과 미니맵도 새 크기에 맞춘다. 추가 적은 카메라 바깥에서 들어오고, 보급 상자는 카메라 안의 선원 근처에 배치된다. HUD에서 자동 조준과 일시정지 버튼은 탭할 수 있고, 게이지와 타이머 영역의 터치는 전장에 전달된다.

Phaser가 선원과 보스 좌표에 맞춰 체력과 기력 게이지를 그린다. 보스 게이지는 현재 체력 구간의 채움 뒤에 다음 구간의 색을 표시한다. 체력과 기력의 현재 수치는 스크린 리더가 읽을 수 있도록 HTML에도 제공하며, 경험치 게이지는 화면 하단에 고정한다.

마우스와 터치 조준은 화면 좌표를 카메라의 월드 좌표로 바꿔 전투 규칙에 전달한다. IJKL을 누르는 동안에는 이동과 독립된 키보드 조준 방향을 전달한다. 자동 조준에서는 `survival.ts`가 카메라 안의 가장 가까운 적을 우선하고, 유효한 대상이 없으면 수동 조준을 따른다. 장비 상자를 주우면 현재 전투의 수집 목록에 넣고, 결과 화면으로 넘어갈 때 `profile.ts`의 기존 저장 키로 합친다. 같은 장비의 구입 여부와 소유 여부는 저장 시점의 프로필을 기준으로 확인한다.

`equipmentSetProgress`가 각 부위의 장착 장비에서 세트별 장착 수와 보너스를 계산한다. 보관함 표시와 전투 시작 능력치에 이 함수를 함께 사용한다. `startingLoadout`은 이정훈의 무기 형태와 공격 수치를 선원 선택 화면과 실제 전투에 전달한다. 기존에 저장된 장착 정보로도 세트 효과가 계산되며, 기존 무기 ID는 장검에 대응한다.

## 스테이지 에셋 확장

1탄 초원은 코드로 만든 반복 텍스처와 길, 깃발을 사용한다. 맵 에셋이 준비되면 Tiled에서 편집한 지형을 Phaser 타일맵으로 적용하고, 캐릭터 에셋은 스프라이트 시트로 연결한다. 에셋을 바꾼 뒤에는 카메라 경계와 공격 범위 표시, 적 무리와 보석의 가독성을 같은 화면에서 확인한다. [타일맵](https://docs.phaser.io/api-documentation/class/tilemaps-tilemap) · [애니메이션](https://docs.phaser.io/phaser/concepts/animations)

### 무한 초원의 구역 생성

잔디는 카메라 좌표에 맞춰 화면 크기의 `TileSprite`로 반복한다. `world.ts`는 화면과 겹치는 432×432 픽셀 구역과 그 바깥 한 줄을 유지한다. 활성 구역이 바뀔 때 지형을 그리는 명령을 갱신한다. 이동 거리가 늘어나도 한 번에 유지하는 지형 규모는 화면 크기에 비례한다. [Phaser TileSprite](https://docs.phaser.io/phaser/concepts/gameobjects/tile-sprite)

지형은 판 시드와 구역 좌표로 결정한다. 한 판에서 같은 좌표로 돌아오면 같은 지형이 보인다. 장애물은 구역 가장자리와 시작 위치 주변을 피해서 배치한다. 캐릭터와 적은 장애물과 부딪히면 통과할 수 없으며, 경계면을 따라 미끄러질 수 있다.

적과 전리품은 전투 규칙에서 만들고 활성 구역 밖으로 벗어나면 정리한다. 보스는 추격을 계속한다. 미니맵은 플레이어 주변만 표시하며, 전장 생성과 스테이지 클리어 판정은 독립적으로 동작한다. 초원·해안·숲·늪·망루는 같은 구역 생성에 다른 타일과 장애물 배치 비율을 적용한다.

### 스테이지 해금과 보스전

`stageUnlocked`는 저장된 클리어 목록으로 진입 가능 여부를 계산한다. 선원 선택과 전투 시작에서도 조건을 확인한다. 숨은 보스는 고정 크기 전장과 하나의 적 객체를 사용한다. `guardian.ts`는 현재 체력 구간의 하한에서 피해를 끊고 전환을 시작한다. 전투 규칙이 패턴별 예고, 소환 위치, 탄막을 계산하며 Phaser와 HTML은 그 상태를 표시한다. 이 전장의 클리어는 문지기 격파로 처리한다.

1탄은 90초가 되면 적 무리 출현을 멈추고 경비대장 전투로 전환한다. 전투 규칙은 경비대장의 격파를 확인해 클리어를 기록한다. 공격 방향과 범위는 예고를 시작할 때 정한다. 돌진 범위는 지형 충돌을 검사해 줄이며, 실제 판정은 매 프레임 이동한 구간만 확인한다. 전투 씬은 계산된 거리와 소환 위치로 예고를 그린다.

## 개발과 배포

`package.json`에서 아래 명령을 실행할 수 있다. Vite의 TypeScript 변환과 별도로 `tsc`로 타입을 검사한다. [Vite TypeScript 문서](https://vite.dev/guide/features.html#typescript)

| 명령 | 설정할 스크립트 | 목적 |
| --- | --- | --- |
| `npm run dev` | `vite --host 127.0.0.1` | 개발 중 브라우저에서 플레이 |
| `npm run build` | `tsc --noEmit && vite build` | 타입 검사와 배포 파일 생성 |
| `npm run preview` | `vite preview --host 127.0.0.1` | 배포 전에 빌드한 결과를 로컬에서 확인 |

첫 버전은 브라우저에서 한 판의 상태를 관리하고, Vite가 만든 `dist/`를 정적 호스팅에 올려 공유할 수 있다. 여러 사용자가 함께 쓰는 랭킹이나 계정별 진행도 동기화가 정해지면 그 기능에 필요한 API와 저장소를 설계한다. [Vite 정적 배포 가이드](https://vite.dev/guide/static-deploy.html)

테스터용 고정 주소는 Cloudflare Pages에 만들 수 있다. [테스트 배포 절차](test-deployment.md)
