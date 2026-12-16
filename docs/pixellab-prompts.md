# PixelLab 입력용 프롬프트 — 붉은장미해적단

이 문서는 PixelLab의 **Create image → Description** 칸에 에셋 하나씩 요청할 때 사용한다. 현재 게임은 초원 바닥을 반복하고 장애물을 코드로 배치하므로, 우선 바닥 타일과 개별 오브젝트, 단일 타격 이미지를 따로 만든다.

## 화면에서 먼저 설정할 것

1. **Create image**를 선택한다.
2. 가능하면 `Pro`를 선택한다. `Pixen`이 더 빠르지만, 먼저 `Pro`로 스타일을 확인한다.
3. **Output size:** `256x256`, **1x1 (1 image)**로 시작한다.
4. **Reference images**에 아래 게임 이미지를 올린다. `Style image`는 결과 크기도 스타일 이미지 크기로 바뀔 수 있으므로, 우선 사용하지 않는다.
5. 아래 프롬프트 하나를 **Description** 칸에 붙여 넣고 생성한다.

### 참조 이미지

- 스타일과 캐릭터 팔레트: [이정훈 이동 방향 시트](../src/assets/captain/turnaround.png) — Reference image 1
- 검과 공격 모션: [이정훈 검격 시트](../src/assets/captain/slash.png) — Reference image 2
- 표정과 동작 참고가 필요할 때: [이정훈 포즈 시트](../src/assets/captain/poses.png) — Reference image 3

참조 이미지를 올렸다면 프롬프트 안의 `reference image 1` 등의 번호는 실제 업로드 순서와 맞춘다. 캐릭터가 들어가지 않는 에셋에서도 색감과 픽셀 표현만 참고한다.

## 1. 초원 바닥 타일

맵 전체가 아니라 현재 반복 배경을 교체할 작은 바닥 질감이다.

```text
Create one seamless top-down pixel-art grass ground tile for a pirate survival game. Dark muted forest-green grass, sparse olive-green pixel clusters, a few tiny dry-grass flecks, very rare tiny pale flowers. Quiet low-contrast surface so small players, enemies, attacks, and pickups remain easy to see. Match the crisp pixel clusters and restrained colors of reference image 1, but do not draw the captain. The tile must repeat cleanly on all four edges. No paths, trees, rocks, water, shadows, text, border, or interface. Single square texture, no collage.
```

## 2. 나무 장애물

```text
Create one separate top-down pixel-art oak tree obstacle for the same game. A compact irregular dark-green leafy crown with a small brown trunk visible at the center and a short dark shadow directly underneath. Clear readable silhouette at 32 pixels. Match the pixel style and muted forest palette of reference image 1. Transparent background. One tree only; no ground, flowers, rocks, scenery, text, or interface.
```

## 3. 바위 장애물

```text
Create one separate top-down pixel-art rock obstacle for the same game. One small rounded gray-green boulder with a few pale sage highlights on its upper-left side and a short dark shadow underneath. Clearly different silhouette from the oak tree. Match the crisp pixel style of reference image 1. Transparent background. One rock only; no ground, plants, scenery, text, or interface.
```

## 4. 호수 오브젝트

```text
Create one small top-down pixel-art lake obstacle for a haunted grassy island. Irregular oval teal water, a narrow muted olive-brown shoreline, and two simple pale blue horizontal glints. Keep the edge compact and readable at small game scale. Match the restrained colors and pixel clusters of reference image 1. No trees, rocks, characters, reflections of scenery, text, or interface. Single object, no collage.
```

## 5. 이정훈의 검격 타격 효과

현재 게임의 이정훈은 진홍색 코트를 입고 커틀러스로 전방을 베는 선장이다. 캐릭터 전체를 다시 생성하지 않고, 검격 효과만 만든다.

```text
Create one transparent pixel-art combat effect for Captain Lee Junghoon's cutlass slash. A short forward-facing crescent sword arc: bright warm-white cutting edge, small antique-gold glints, restrained crimson after-trail matching the coat in reference image 1, and a few tiny sharp pixels at the impact tip. Match the sword direction and colors in reference image 2. The effect must stay compact and clear over a dark-green game background. No character, sword, enemy, full circle, explosion, smoke, text, or interface. One isolated effect on transparent background.
```

## 6. 적 피격 표시

```text
Create one tiny transparent pixel-art enemy hit effect. A very brief cream-white impact spark with two or three short crimson pixels, clear against dark green grass. Compact burst, strong center, no large flash, no smoke, no character, no enemy, no text, and no interface. Match the crisp pixels of reference image 1.
```

## 7. 포격 착탄 효과

이 이미지는 **착탄 순간의 효과 하나**만 표현한다. 포격 전 위험 원 표시는 게임 코드에서 따로 그리는 편이 플레이어에게 더 분명하다.

```text
Create one compact transparent pixel-art cannon impact effect for a top-down pirate survival game. A small warm amber and cream-white burst at ground level, a few orange pixel sparks radiating outward, and only two or three dark smoke pixels. Keep the center compact and the nearby play field visible. Match the crisp pixel style of reference image 1. No cannon, cannonball, warning circle, characters, scenery, text, or interface. One isolated impact effect.
```

## 사용 메모

- 매 생성 때 **프롬프트 하나만** 넣고 결과를 확인한다. 한 화면에 아이콘 여러 개나 스프라이트 시트를 한꺼번에 그리게 하지 않는다.
- 처음에는 바닥 타일, 검격, 피격 효과 세 개만 만들어 실제 게임 크기에서 확인한다. 잘 읽히면 같은 참조 이미지와 스타일로 나머지 소모품·특수공격을 만든다.
- 배경이 투명해야 하는 검격·피격·착탄 효과는 생성 결과의 투명도를 확인한다. 불투명 배경이 생기면 해당 효과만 다시 생성한다.
- 256×256 출력은 작업용 원본이다. 게임에 넣기 전에는 코드에서 표시할 크기와 맞춰 축소해 선명도를 확인한다. 풀밭은 반복 경계가 자연스러운지 먼저 확인한다.
- 이 프롬프트는 이미지 파일을 만드는 요청이다. 게임 코드가 자동으로 바뀌지는 않는다. 채택한 파일을 코드에 연결할 때는 [게임 리소스 규격](game-assets.md)에 출처와 경로를 기록한다.
