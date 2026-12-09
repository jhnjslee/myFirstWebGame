# Cloudflare Pages 테스트 배포

붉은장미해적단은 Vite가 만든 `dist/`만 올리면 브라우저에서 실행된다. Cloudflare Pages 프로젝트를 만들면 테스터에게 `<프로젝트명>.pages.dev` 주소를 공유할 수 있다. 같은 프로젝트의 **Production**에 새 빌드를 배포할 때마다 이 주소에서 최신 빌드가 열린다. 배포 뒤에는 로컬 개발 서버를 종료해도 접속할 수 있다. [Cloudflare Pages Git 연동](https://developers.cloudflare.com/pages/get-started/git-integration/) · [Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/)

## GitHub에 푸시할 때 자동 배포

테스트 버전을 계속 갱신할 예정이라면 이 방식으로 프로젝트를 만든다.

1. `git status --short`로 커밋할 파일을 확인하고 게임 소스, 에셋, `package-lock.json`을 커밋한다. 첫 커밋은 `git push -u origin main`으로 올린다.
2. Cloudflare 대시보드에서 **Workers & Pages → Create application → Pages → Connect to Git**을 고른다. GitHub에 연결하고 `myFirstWebGame` 저장소를 선택한다.
3. 아래 값으로 **Save and Deploy**를 누른다.

| 설정 | 값 |
| --- | --- |
| Project name | `crimson-rose-playtest` 등 사용 가능한 이름 |
| Production branch | `main` |
| Root directory | 기본값 (저장소 루트) |
| Build command | `npm run build` |
| Build output directory | `dist` |

빌드 이미지의 Node.js는 `20.19.x` 또는 `22.12.0` 이상이 필요하다. Pages의 v3 이미지에 포함된 Node.js 22는 이 프로젝트의 Vite 요구 조건을 충족한다. [Pages 빌드 이미지](https://developers.cloudflare.com/pages/configuration/build-image/) · [Vite 7 문서](https://v7.vite.dev/guide/)

4. 첫 배포가 성공하면 프로젝트 화면의 `*.pages.dev` 주소를 테스터에게 공유한다. 다음부터는 테스트할 변경을 커밋해 `main`에 푸시하면 Cloudflare가 새로 빌드하고 같은 주소를 갱신한다. 다른 브랜치는 Preview 설정에 따라 미리보기로 배포된다. [Cloudflare GitHub 연동](https://developers.cloudflare.com/pages/configuration/git-integration/github-integration/)

## 로컬에서 빌드하고 바로 배포

현재 작업 파일을 오늘 바로 한 번 공유하려면 `npm run build`를 실행하고 Cloudflare 대시보드의 **Workers & Pages → Create application → Get started → Drag and drop your files**에 `dist/`를 올린다. 이후 같은 프로젝트의 **Create a new deployment → Production**에서 새 `dist/`를 올리면 고정 주소가 갱신된다. [Cloudflare Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/#drag-and-drop)

같은 작업을 CLI로 실행하려면 처음 한 번 로그인한다. 프로젝트를 CLI에서 새로 만들 경우 이름과 Production 브랜치를 지정한다.

```sh
npx wrangler login
npx wrangler pages project create crimson-rose-playtest --production-branch main
```

대시보드에서 이미 만든 프로젝트라면 `pages project create` 단계는 건너뛴다. 아래의 프로젝트 이름과 브랜치를 실제 설정에 맞추고, 배포할 때마다 프로젝트 루트에서 실행한다.

```sh
npm run build && npx wrangler pages deploy dist --project-name crimson-rose-playtest --branch main
```

이 명령은 로컬 파일을 빌드하고 빌드가 성공했을 때 배포한다. `npm run dev`는 개발용 주소를 열며, `npm run preview`는 빌드 결과를 로컬에서 확인한다. Direct Upload로 만든 프로젝트에 Pages의 기본 Git 연동을 추가하려면 새 프로젝트가 필요하다. 같은 주소를 유지하면서 푸시로 배포하려면 GitHub Actions에서 Wrangler를 실행할 수 있다. [Wrangler Pages 명령](https://developers.cloudflare.com/workers/wrangler/commands/pages/) · [Direct Upload와 CI](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/)

## 테스터 접근 관리

`crimson-rose-playtest.pages.dev`와 개별 배포 주소는 Cloudflare Access로 보호한다. 공유용 주소는 그대로 쓰고, **Zero Trust → Access controls → Applications**에서 기본 주소와 미리보기 주소의 허용 정책을 관리한다. [Pages 접근 제한 설정](https://developers.cloudflare.com/pages/platform/known-issues/#enable-access-on-your-pagesdev-domain)

테스터 이메일은 **Access controls → Policies → Crimson Rose playtest testers**의 `Allow → Include → Emails` 조건에서 추가하거나 제거한다. 기본 주소와 미리보기 주소가 이 정책을 공유한다. 승인된 테스터는 **One-time PIN**으로 이메일을 확인한다. [Access 정책](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/) · [일회용 PIN 설정](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/)

## 링크를 공유하기 전

- 모바일에서는 가로 화면을 권장한다. 세로에서 잠깐 뜨는 회전 안내가 시작과 조작을 막지 않는지, 전투 중 회전해도 같은 판이 이어지는지 확인한다.
- 배포된 주소에서 **해적선 항해실 → 항로 선택 → 1탄 → 선원 선택 → 전투 시작**을 열고 이동을 확인한다. 훈련실에서는 연습 전장을 열고 왼쪽 몬스터·보스 소환 버튼을 확인한다.
- 장비, 금화, 설정은 브라우저의 `localStorage`에 저장된다. 테스트 주소를 처음 열면 새 진행도로 시작하며, 같은 주소와 브라우저를 쓰면 이후 배포에서도 저장된 진행도를 불러온다.
