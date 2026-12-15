# 자유항구 챕터 에셋과 로컬 테스트

기존 Vite + Phaser 프로젝트에서 원정 전투는 `src/dungeon-ui.ts`의 전장과 `src/game/dungeon/expedition*.ts`의 시뮬레이션을 사용한다. 로비, 카드 조합, 성장 및 저장은 기존 진입점을 유지한다.

## 구역과 연결

아래 파일은 모두 [배경 폴더](../src/assets/godot/backgrounds/chapter_01)에 있으며 크기는 2172×724다. 각 구역은 3웨이브다. 구역을 끝내고 카드를 선택한 뒤 **다음 구역**을 누르면 화면 내부가 오른쪽으로 이어지고 다음 구역의 첫 웨이브가 시작한다. 성 입구 보상은 다음 구역 진입 전에 선택해야 한다.

| 구역 | 배경 | 주요 구성 |
| --- | --- | --- |
| 01 성 지하 감옥 | `stage_01_prison.png` | 항구 경비대 순찰 |
| 02 성 내부 중정 | `stage_02_courtyard.png` | 검병·장총병 |
| 03 성 입구 | `stage_03_castle_gate.png` | 성문 돌파 후 카드 보상 |
| 04 마을 광장 | `stage_04_town_square.png` | 3웨이브 용병대장 |
| 05 마을 시가지 | `stage_05_town_street.png` | 용병·현상금 사냥꾼 |
| 06 항구 입구 | `stage_06_harbor_entrance.png` | 창고의 마지막 순찰 |
| 07 항구 | `stage_07_harbor.png` | 경비대장 2페이즈와 탑승 |

각 이미지에는 전투 발이 놓일 바닥의 위·아래 값을 [장면 설정](../src/dungeon-scenes.ts)에 기록한다. 이미지 가로세로 비율을 유지한다. 절벽이나 건물의 경계가 서로 일치하지 않으므로 구역 이동 중 짧게 어두워지는 전환을 사용한다. 특히 성 입구→마을 광장, 광장→시가지는 원본에서 시점과 건물 윤곽이 다르다. 실외의 비는 원본에 그려져 있다.

## 스프라이트 교체

실제 검사 폴더명은 [charaters/swordsman](../src/assets/godot/charaters/swordsman), 경비병은 [charaters/enemies/harbor_guard](../src/assets/godot/charaters/enemies/harbor_guard)다.

| 캐릭터 | 96×96 셀 기준 프레임 수 |
| --- | --- |
| 해적 검사 | `base.png` 1, `hurt.png` 5, `slash 3.png` 13, `Idle.png`·`walk.png`·`run.png`·`combat.png`·`slash 1.png`·`slash 2.png`·`dash slash.png`·`down.png`·`get-up.png` 각 9 |
| 항구 경비병 | `base.png` 1, `harbor guard 1 hurt.png` 5, `harbor guard 1 idle.png`·`walk.png`·`slash.png`·`dead.png` 각 9. 네 파일 모두 `harbor guard 1 ` 접두사를 사용한다. |

[애니메이션 설정](../src/dungeon-chapter-sprites.ts)에서 파일, 셀 크기, FPS, 반복, 배율, 중심점과 발 위치를 관리한다. 96×96 한 줄 시트는 같은 경로에 덮어쓰면 새 열 수를 읽는다. 여러 행은 `rows`·`columns`를 적을 수 있고 참조 셀은 `first`·`count`로 제외한다. 완전히 투명한 빈 셀은 건너뛴다. 공격·효과 프레임은 미리보기의 타이밍 표식이며 실제 데미지·재사용 시간은 원정 시뮬레이션이 결정한다. 검사 기본 방향은 오른쪽, 경비병은 왼쪽이다.

새 캐릭터는 전용 폴더와 스프라이트 설정을 추가한 뒤 기존 전장 렌더러의 캐릭터 ID에 연결한다. 새 배경은 이미지와 바닥 위치를 장면 설정에, 구역 이름과 웨이브를 `chapter.ts`·`waves.ts`에 등록한다. 챕터 밖 테스트용 복제 캐릭터는 실제 파티에 추가되지 않는다.

## 로컬에서 확인

[게임](http://localhost:5174/)의 로비에서 원소연구실을 열어 원정을 시작한다. [개발 미리보기](http://localhost:5174/dev/chapter-preview/)에서는 구역 선택, 연속 이동, 전투 바닥, FPS·배율·방향·반복·프레임 재확인과 1+5 / 3+10 / 4+15 배치를 사용할 수 있다. 프로젝트 자동 테스트에는 21웨이브 완주, 보상 중복 방지, 프레임 수 계산과 보스 페이즈 조건이 포함된다.

장총 경비병·용병·현상금 사냥꾼·중간 보스·경비대장 두 페이즈용 개별 스프라이트는 기존 전장 에셋을 임시로 사용한다. 횃불, 물방울, 깃발, 잎, 웅덩이, 분수, 천막, 파도, 돛과 선박 동작은 독립 PNG나 시트가 필요하다. 탑승은 배 방향으로 걸어간 뒤 어두워지는 화면 전환으로 처리한다.

## 변경 파일과 확인 범위

- 구역·전투·저장 데이터 — `src/game/dungeon/chapter.ts`, `waves.ts`, `expedition.ts`, `expedition-combat.ts`, `expedition-state.ts`, `expedition-profile.ts`
- 화면과 애니메이션 — `src/dungeon-ui.ts`, `dungeon-scenes.ts`, `dungeon-chapter-field.ts`, `dungeon-chapter-sprites.ts`, `dungeon-projection.ts`, `dungeon-arena.ts`, `dungeon-hero-motion.ts`, `dungeon-wave-view.ts`, `dungeon.css`
- 미리보기·테스트·문서 — `dev/chapter-preview/index.html`, `src/dungeon-chapter-preview.ts`, `tests/dungeon.test.mjs`, `tests/expedition-lobby.test.mjs`, `docs/game-assets.md`, 이 문서
- 브라우저 1280×720에서 01→02→03 전환과 고정 HUD를 확인했다. 기본 검사 1인 편성은 03 구역의 세 번째 웨이브에서 패배했다. 4인 편성의 21웨이브 완주·보상·최종 보스 2페이즈는 자동 시뮬레이션으로 검증했다. 브라우저에서 최종 탑승까지 직접 완주하는 테스트와 모바일 실기기 테스트는 남아 있다.
