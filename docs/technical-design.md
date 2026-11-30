# 기술 구성

[프로젝트 README](../README.md) · [게임 기획](game-design.md) · [개발 로드맵과 품질 기준](development-roadmap.md)

## 브라우저 전투 테스트

현재 프로토타입은 **TypeScript + Phaser 4 + Vite**를 사용한다. Phaser는 1탄 초원의 카메라, 픽셀 스프라이트, 전투 이펙트를 그린다. 메뉴와 저장 데이터는 기존 브라우저 UI와 TypeScript 로직에서 관리한다.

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
├── equipment-ui.ts         상점 장비, 보관함, 전투 결과 장비 표시
├── style.css               페이지와 버튼의 스타일
└── game/
    ├── characters.ts       선원별 기본 스탯과 능력 설명
    ├── survival.ts         전투, 경험치, 무작위 강화와 판 종료
    ├── stages.ts           스테이지와 전장 크기
    ├── profile.ts          지갑, 영구 강화, 장비 및 설정 저장
    ├── equipment.ts        장비 카탈로그와 스테이지별 드롭 규칙
    ├── enemies.ts          적 유형별 능력치와 출현 시간표
    ├── field-items.ts      전장 소모품 이름과 효과 표시 정보
    ├── battle-scene.ts     Phaser 전장, 카메라, 액터와 전투 효과
    ├── pixel-art.ts        선택 화면 초상화와 전장 스프라이트 텍스처
    └── sound.ts            획득, 레벨업과 결과 효과음
```

`BattleScene`은 Phaser에서 받은 경과 시간으로 `main.ts`의 전투 갱신을 실행한다. `survival.ts`가 갱신한 상태를 Phaser의 액터와 HTML HUD가 함께 읽는다. 강화 선택 중에는 공격과 이동, 타이머와 걷기 애니메이션이 멈춘다. 전투 모듈과 Phaser는 첫 전투 시작 시 로드된다.

전장은 브라우저의 동적 뷰포트 높이를 채운다. Phaser의 `RESIZE` 모드가 전장 요소의 크기에 맞춰 캔버스와 카메라를 조정한다. 화면 비율이 바뀌면 지형과 미니맵도 새 크기에 맞춘다. 추가 적은 카메라 바깥에서 들어오고, 보급 상자는 카메라 안의 선원 근처에 배치된다. HUD에서 자동 조준과 일시정지 버튼은 탭할 수 있고, 게이지와 타이머 영역의 터치는 전장에 전달된다.

마우스와 터치 조준은 화면 좌표를 카메라의 월드 좌표로 바꿔 전투 규칙에 전달한다. IJKL을 누르는 동안에는 이동과 독립된 키보드 조준 방향을 전달한다. 자동 조준에서는 `survival.ts`가 카메라 안의 가장 가까운 적을 우선하고, 유효한 대상이 없으면 수동 조준을 따른다. 장비 상자를 주우면 현재 전투의 수집 목록에 넣고, 결과 화면으로 넘어갈 때 `profile.ts`의 기존 저장 키로 합친다. 같은 장비의 구입 여부와 소유 여부는 저장 시점의 프로필을 기준으로 확인한다.

## 스테이지 에셋 확장

1탄 초원은 코드로 만든 반복 텍스처와 길, 깃발을 사용한다. 맵 에셋이 준비되면 Tiled에서 편집한 지형을 Phaser 타일맵으로 적용하고, 캐릭터 에셋은 스프라이트 시트로 연결한다. 에셋을 바꾼 뒤에는 카메라 경계와 공격 범위 표시, 적 무리와 보석의 가독성을 같은 화면에서 확인한다. [타일맵](https://docs.phaser.io/api-documentation/class/tilemaps-tilemap) · [애니메이션](https://docs.phaser.io/phaser/concepts/animations)

### 무한 초원 설계안

잔디 바닥은 지금처럼 화면 크기의 `TileSprite` 하나를 카메라 좌표에 맞춰 반복한다. 꽃, 바위, 나무, 폐허처럼 위치가 있는 지형은 512×512 픽셀 구역으로 나누고 화면 주변 구역만 활성화한다. [Phaser TileSprite](https://docs.phaser.io/phaser/concepts/gameobjects/tile-sprite)

1. 캐릭터를 따라가는 카메라의 `worldView`와 바깥 한 구역을 기준으로 필요한 구역을 구한다. 화면 크기와 확대율에 따라 구역 수가 달라진다. 필요한 구역 목록이 바뀔 때 들어오는 구역의 오브젝트를 배치하고, 멀어진 구역의 오브젝트는 풀로 돌려보낸다. [Phaser 카메라의 월드 영역](https://docs.phaser.io/phaser/concepts/cameras#world-view)
2. 지형의 난수는 `판 시드 + 구역 X + 구역 Y`로 정한다. 같은 판에서 같은 좌표에 돌아오면 같은 초원과 바위가 보인다. 다음 판의 풍경을 바꾸려면 새 시드를 쓴다. 긴 길이나 바이옴은 월드 좌표에서 정해 이웃 구역 경계에서도 이어지게 한다.
3. 적 생성과 전투 보상은 기존 전투 규칙에서 관리한다. 지형 구역을 다시 그릴 때 이미 먹은 보상은 복원되지 않아야 한다. 상자처럼 상태가 바뀌는 지형 오브젝트가 추가되면 구역 좌표와 오브젝트 ID로 상태를 기억한다.
4. 이 설계를 적용할 때 초원의 카메라·이동 경계를 함께 푼다. 전체 스테이지 크기를 그리는 현재 미니맵은 플레이어 주변 표시로 바꾼다. 90초 클리어와 엔딩은 지형 생성과 독립적으로 동작한다.

처음에는 잔디, 장식 두 종류, 시드 하나를 써서 왕복할 때 배치가 동일한지와 오래 이동한 뒤에도 활성 구역 수가 일정 범위에 머무는지 확인한다.

## 개발과 배포

`package.json`에서 아래 명령을 실행할 수 있다. Vite의 TypeScript 변환과 별도로 `tsc`로 타입을 검사한다. [Vite TypeScript 문서](https://vite.dev/guide/features.html#typescript)

| 명령 | 설정할 스크립트 | 목적 |
| --- | --- | --- |
| `npm run dev` | `vite --host 127.0.0.1` | 개발 중 브라우저에서 플레이 |
| `npm run build` | `tsc --noEmit && vite build` | 타입 검사와 배포 파일 생성 |
| `npm run preview` | `vite preview --host 127.0.0.1` | 배포 전에 빌드한 결과를 로컬에서 확인 |

첫 버전은 브라우저에서 한 판의 상태를 관리하고, Vite가 만든 `dist/`를 정적 호스팅에 올려 공유할 수 있다. 여러 사용자가 함께 쓰는 랭킹이나 계정별 진행도 동기화가 정해지면 그 기능에 필요한 API와 저장소를 설계한다. [Vite 정적 배포 가이드](https://vite.dev/guide/static-deploy.html)

테스터용 고정 주소는 Cloudflare Pages에 만들 수 있다. [테스트 배포 절차](test-deployment.md)
