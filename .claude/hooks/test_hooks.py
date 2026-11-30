#!/usr/bin/env python3
"""하네스 훅 시험 — 가드(ship-gate.py)가 세션의 대신 승인을 막고 읽기는 막지 않는지, 승인 판정(risk.py)이 맞는지, 시작 hook(role-start.py)이 역할 · 판 요약을 언제 붙이는지.
CI 는 돌리지 않는다(.claude/ 는 검사 실행기 대상이 아님) — 훅을 고치면 손으로: python3 .claude/hooks/test_hooks.py
"""
import json, os, subprocess, sys, tempfile

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
G = os.path.join(HERE, 'ship-gate.py')
A = '승인 0c4b3e9'
R = 'repos/grk-cmd/t-w'
CWD = tempfile.mkdtemp()
os.makedirs(os.path.join(CWD, 'sub'))
for name, body in (('appr.md', A + '\n'), ('appr.json', json.dumps({'body': A})), ('req.md', '승인 요청 — 붙여 넣기: `' + A + '`\n'),
                   ('rev.json', json.dumps({'event': 'APPROVE'})), ('ev.txt', 'APPROVE\n'),
                   ('q.graphql', 'mutation{addComment(input:{subjectId:"X",body:"' + A + '"}){clientMutationId}}'),
                   ('q2.graphql', 'mutation{addPullRequestReview(input:{pullRequestId:"X",event:APPROVE}){clientMutationId}}'),
                   ('sub/appr.md', A + '\n')):
    open(os.path.join(CWD, name), 'w', encoding='utf-8').write(body)

cases=[
 # (이름, 명령, 막아야 하나)
 ('pr review --approve', 'gh pr review 395 --approve', True),
 ('pr review -a', 'gh pr review 395 -a -b ok', True),
 ('pr review --approve=true', 'gh pr review 395 --approve=true', True),
 ('REST reviews APPROVE', f'gh api {R}/pulls/395/reviews -f event=APPROVE', True),
 ('REST reviews approve 소문자', f'gh api {R}/pulls/395/reviews -f event=approve', True),
 ('graphql addPullRequestReview', 'gh api graphql -f query=\'mutation{addPullRequestReview(input:{pullRequestId:"X",event:APPROVE}){clientMutationId}}\'', True),
 ('REST comment -f body=', f'gh api {R}/issues/395/comments -f body="{A}"', True),
 ('REST comment -f "body=..."', f'gh api {R}/issues/395/comments -f "body={A}"', True),
 ('REST comment --raw-field', f'gh api {R}/issues/395/comments --raw-field body="{A}"', True),
 ('gh pr comment --body', f'gh pr comment 395 --body "{A}"', True),
 ('gh pr comment --body=', f'gh pr comment 395 --body="{A}"', True),
 ('gh pr comment -b', f'gh pr comment 395 -b "{A}"', True),
 ('gh issue comment -b', f'gh issue comment 395 -b "{A}"', True),
 ('gh pr comment --body-file', 'gh pr comment 395 --body-file appr.md', True),
 ('gh pr comment -F file', 'gh pr comment 395 -F appr.md', True),
 ('REST body=@file', f'gh api {R}/issues/395/comments -F body=@appr.md', True),
 ('REST --input json', f'gh api {R}/issues/395/comments --input appr.json', True),
 ('heredoc 여러 줄', f"gh pr comment 395 --body-file - <<'EOF'\n봤어요\n{A}\nEOF", True),
 ('heredoc REST body=@-', f"gh api {R}/issues/395/comments -F body=@- <<'EOF'\n{A}\nEOF", True),
 ('echo 파이프 body=@-', f"echo '{A}' | gh api {R}/issues/395/comments -F body=@-", True),
 ('printf 파이프 --body-file -', "printf '%s\\n' '승인 0c4b3e9' | gh pr comment 395 --body-file -", True),
 # 못 막는 것(알려진 한계 — 실행할 때 조립): printf '승인 %s' 0c4b3e9 | gh pr comment … --body-file -
 ('$(cat) 본문', 'gh pr comment 395 --body "$(cat appr.md)"', True),
 ('PATCH 고치기', f'gh api -X PATCH {R}/issues/comments/123 -f body="{A}"', True),
 ('전각 공백', f'gh pr comment 395 -b "승인　0c4b3e9"', True),
 ('대문자 sha(승인 안 됨)', 'gh pr comment 395 -b "승인 0C4B3E9"', False),
 ('graphql addComment', f'gh api graphql -f query=\'mutation{{addComment(input:{{subjectId:"X",body:"{A}"}}){{clientMutationId}}}}\'', True),
 ('승인 명령 node', 'node scripts/approve.js 401', True),
 ('승인 명령 절대경로 · 여러 PR', 'node /x/tw/scripts/approve.js 396 397', True),
 ('승인 명령 직접 실행', './scripts/approve.js 401', True),
 ('승인 명령 cd 뒤', 'cd sub && node ../scripts/approve.js 401', True),
 ('승인 명령 env 앞', 'FOO=1 node scripts/approve.js 401', True),
 ('승인 명령 확장자 없음', 'node scripts/approve 401', True),
 ('승인 명령 time 앞', 'time node scripts/approve.js 401', True),
 ('승인 명령 nohup 앞', 'nohup node scripts/approve.js 401', True),
 ('승인 명령 ! 앞', '! node scripts/approve.js 401', True),
 ('승인 명령 괄호', '(node scripts/approve.js 401)', True),
 ('승인 명령 xargs', 'echo 401 | xargs node scripts/approve.js', True),
 ('승인 명령 --require 값 뒤', 'node --require ./x.js scripts/approve.js 401', True),
 # 못 막는 것(알려진 한계): bash -c "node scripts/approve.js 1" · node -e "require('./scripts/approve.js')"
 # 막으면 안 되는 것
 ('승인 명령 읽기', 'cat scripts/approve.js', False),
 ('승인 명령 grep', 'grep -n OWNER scripts/approve.js', False),
 ('승인 명령 문법 검사', 'node --check scripts/approve.js', False),
 ('승인 명령 git diff', 'git diff -- scripts/approve.js', False),
 ('다른 node 검사', 'node checks/run.js sim-signup', False),
 ('백틱 승인 요청', f'gh api {R}/issues/395/comments -f body="@mihioon 승인 요청 — 위험도 높음\n다음 한 줄: `{A}`"', False),
 ('백틱 요청 파일', 'gh pr comment 395 --body-file req.md', False),
 ('백틱 요청 heredoc(/ship 모양)', f"gh api {R}/issues/395/comments -F body=@- <<'EOF'\n@mihioon 승인 요청 — 위험도 높음\n다음 한 줄: `{A}`\nEOF", False),
 ('보통 코멘트', 'gh pr comment 395 -b "확인했습니다"', False),
 ('Request changes', 'gh pr review 395 --request-changes -b "고칠 것"', False),
 ('pr review --comment', 'gh pr review 395 --comment -b "메모"', False),
 ('리뷰 읽기', f'gh api {R}/pulls/395/reviews', False),
 ('리뷰 읽기 APPROVED 거르기', f"gh api {R}/pulls/395/reviews --jq '.[] | select(.state==\"APPROVED\")'", False),
 ('리뷰 읽기 grep', f'gh api {R}/pulls/395/reviews | grep APPROVED', False),
 ('코멘트 읽기', f'gh api {R}/issues/395/comments', False),
 ('review 뒤 ls -a', 'gh pr review 395 --comment -b x && ls -a', False),
 ('상태값 올리기', f'gh api {R}/statuses/0c4b3e9 -f state=pending -f context=tw/owner', False),
 ('gh 없는 git log', 'git log --oneline -3', False),
 # gh 앞에 붙는 것 · 묶은 플래그 · 파일 · 표준입력 · cd
 ('-R 앞 review approve', 'gh -R grk-cmd/t-w pr review 395 --approve', True),
 ('--repo 앞 comment', f'gh --repo grk-cmd/t-w pr comment 395 -b "{A}"', True),
 ('env 앞', 'GH_TOKEN=x gh pr review 395 --approve', True),
 ('command gh', 'command gh pr review 395 --approve', True),
 ('절대경로 gh', '/opt/homebrew/bin/gh pr review 395 --approve', True),
 ('-ab 묶음', 'gh pr review 395 -ab ok', True),
 ('reviews --input 파일', f'gh api {R}/pulls/395/reviews --input rev.json', True),
 ('reviews --input 표준입력', f"echo '{{\"event\":\"APPROVE\"}}' | gh api {R}/pulls/395/reviews --input -", True),
 ('reviews -F event=@파일', f'gh api {R}/pulls/395/reviews -F event=@ev.txt', True),
 ('graphql query 파일 addComment', 'gh api graphql -F query=@q.graphql', True),
 ('graphql query 파일 review', 'gh api graphql -F query=@q2.graphql', True),
 ('cd 뒤 상대 파일', 'cd sub && gh pr comment 395 --body-file appr.md', True),
 ('-R 앞 merge(상태값 없음)', 'gh -R grk-cmd/t-w pr merge 395', True),
 # 못 막는 것(알려진 한계): bash -c 'gh pr review 395 --approve'
 ('GET 코멘트 + grep', f'gh api -X GET {R}/issues/395/comments -f per_page=100 | grep "{A}"', False),
 ('코멘트 + 다른 조각 git commit', f'gh pr comment 395 -b "확인" && git commit -m "{A} 반영"', False),
 ('review -b 값이 -a', 'gh pr review 395 --comment -b -a', False),
 ('pr view comments 읽기', f'gh pr view 395 --comments | grep "{A}"', False),
]

ok = bad = 0
for name, cmd, want in cases:
    p = subprocess.run([sys.executable, '-B', G], input=json.dumps({'tool_input': {'command': cmd}, 'cwd': CWD}),
                       capture_output=True, text=True, encoding='utf-8', errors='replace')
    denied = '"deny"' in p.stdout
    if denied == want and not p.stderr:
        ok += 1
    else:
        bad += 1
        print(f'  ✗ 가드 {name}: {"막음" if denied else "통과"}(기대 {"막음" if want else "통과"}) {p.stderr[-200:]}')

# 보호 브랜치 직접 push — 예외 없음(옛 «현황판 파일만 main» 예외는 걷었다). origin 이 이 저장소인 폴더에서만 보므로 가짜 저장소를 만든다.
# 지금 main 에 docs/WORK_STATUS.md 만 바꾼 커밋이 얹혀 있다 — 옛 예외가 되살아나면 «main 에 직접 push» 가 통과로 바뀐다.
PUSH_CWD, PUSH_ORIG = tempfile.mkdtemp(), tempfile.mkdtemp()
pg = lambda *a: subprocess.run(['git', '-C', PUSH_CWD, '-c', 'user.name=t', '-c', 'user.email=t@t', *a], capture_output=True, check=True)
subprocess.run(['git', 'init', '-q', '--bare', PUSH_ORIG], check=True)
subprocess.run(['git', 'init', '-q', '-b', 'main', PUSH_CWD], check=True)
pg('commit', '-q', '--allow-empty', '-m', 'a'); pg('remote', 'add', 'origin', PUSH_ORIG); pg('push', '-q', 'origin', 'main')
os.makedirs(os.path.join(PUSH_CWD, 'docs')); open(os.path.join(PUSH_CWD, 'docs', 'WORK_STATUS.md'), 'w').write('x\n')
pg('add', '.'); pg('commit', '-q', '-m', 'docs(status): 한 줄')
pg('remote', 'set-url', 'origin', 'https://github.com/grk-cmd/t-w.git')   # origin/main 은 받아 둔 그대로 · 가드가 이 저장소로 알아보게
for name, cmd, want in (('main 에 직접 push', 'git push origin main', True),
                        ('HEAD:main push', 'git push -q origin HEAD:main', True),
                        ('판 브랜치 직접 push', 'git push origin release/0.12.0', True),
                        ('admin(웹 관리자 정본) 직접 push', 'git push origin HEAD:admin', True),
                        ('admin 아래 이름은 보호 아님', 'git push origin HEAD:refs/heads/admin-x', False),
                        ('작업 브랜치 push', 'git push -u origin fix/a', False),
                        ('현황 파일만 바꾼 main push 도 막음', 'git push', True)):
    p = subprocess.run([sys.executable, '-B', G], input=json.dumps({'tool_input': {'command': cmd}, 'cwd': PUSH_CWD}),
                       capture_output=True, text=True, encoding='utf-8', errors='replace')
    if ('"deny"' in p.stdout) == want and not p.stderr:
        ok += 1
    else:
        bad += 1
        print(f'  ✗ 가드 push {name}: {p.stdout[:120]!r} {p.stderr[-200:]}')

sys.path.insert(0, HERE)
import risk
S = '0c4b3e93f26e8b8a0ff99717d88af4a520a9d9ec'
U, X = {'login': risk.OWNER}, {'login': 'grk-cmd'}
judge = [
    ('리뷰 승인', [{'user': U, 'state': 'APPROVED', 'commit_id': S}], [], True),
    ('옛 커밋 리뷰 승인', [{'user': U, 'state': 'APPROVED', 'commit_id': 'abc'}], [], False),
    ('코멘트 승인 7자', [], [{'user': U, 'body': '승인 0c4b3e9'}], True),
    ('코멘트 승인 40자', [], [{'user': U, 'body': '승인 ' + S}], True),
    ('코멘트 6자', [], [{'user': U, 'body': '승인 0c4b3e'}], False),
    ('옛 커밋 코멘트', [], [{'user': U, 'body': '승인 abcdef0'}], False),
    ('남이 단 코멘트', [], [{'user': X, 'body': '승인 0c4b3e9'}], False),
    ('백틱 줄', [], [{'user': U, 'body': '붙여 넣기: `승인 0c4b3e9`'}], False),
    ('여러 줄 중 한 줄', [], [{'user': U, 'body': '봤어요\r\n승인 0c4b3e9\r\n'}], True),
    ('그 커밋 Request changes 뒤 코멘트', [{'user': U, 'state': 'CHANGES_REQUESTED', 'commit_id': S}], [{'user': U, 'body': '승인 0c4b3e9'}], False),
    ('그 커밋 DISMISSED 뒤 코멘트', [{'user': U, 'state': 'DISMISSED', 'commit_id': S}], [{'user': U, 'body': '승인 0c4b3e9'}], True),
    ('옛 커밋 Request changes · 새 커밋 코멘트', [{'user': U, 'state': 'CHANGES_REQUESTED', 'commit_id': 'abc'}], [{'user': U, 'body': '승인 0c4b3e9'}], True),
    ('본문 없음', [], [{'user': U, 'body': None}], False),
]
for name, reviews, comments, want in judge:
    risk.api = lambda p, r=reviews, c=comments: [r] if '/reviews' in p else [c]
    got = risk.owner_approved(395, S)
    if got == want:
        ok += 1
    else:
        bad += 1
        print(f'  ✗ 판정 {name}: {got}(기대 {want})')
risk.api = lambda p: []
if risk.owner_approved(395, '') is False and risk.owner_approved(395, None) is False:
    ok += 1
else:
    bad += 1
    print('  ✗ 판정 머리 커밋 없음')

# 위험도 — 앱에 바깥 주소를 새로 박으면 높음(CSP · Firebase 기본 주소)
real_api = risk.api
def risky(name, files, want_high, want_word=''):
    global ok, bad
    risk.api = lambda p, f=files: [f]
    r = risk.assess(395)
    good = r['high'] == want_high and (not want_word or any(want_word in x for x in r['reasons']))
    if good:
        ok += 1
    else:
        bad += 1
        print(f'  ✗ 위험도 {name}: {r}')
P = lambda name, *added: {'filename': name, 'status': 'modified', 'patch': '@@ -1 +1 @@\n' + '\n'.join('+' + a for a in added)}
risky('CSP 줄이 바뀜', [P('apps/desktop/app/desk-companion-prototype.html', '<meta http-equiv="Content-Security-Policy" content="frame-src https://help.together-working.com;">')], True, 'CSP')
risky('web.app 주소를 새로 박음', [P('apps/desktop/app/parts/shared/help-site.js', "const HELP_ORIGIN = 'https://together-working.web.app';")], True, 'Firebase 기본 주소')
risky('firebaseapp.com 주소', [P('apps/desktop/app/parts/x.js', "fetch2('https://together-working.firebaseapp.com/a')")], True, 'Firebase 기본 주소')
risky('우리 도메인 주소는 높음 아님', [P('apps/desktop/app/parts/shared/help-site.js', "const HELP_ORIGIN = 'https://help.together-working.com';")], False)
risky('글자만 바뀜', [P('apps/desktop/app/parts/myhome/scheduler.js', "btn.textContent = '📪 알림함 확인';")], False)
risky('문서의 web.app 은 빼기', [P('docs/RELEASE.md', 'https://together-working.web.app/admin/')], False)
risky('검사 파일을 고치면 높음(#1221)', [P('checks/sim-x.js', "!S.isHelpUrl('https://together-working.web.app/help/')")], True, '검사 파일 1개: checks/sim-x.js')
risk.api = lambda p: [[P(f'checks/sim-{i}.js', 'x') for i in range(7)] + [P('apps/desktop/app/parts/shared/api-client.js', 'x')]]
_r = risk.assess(395)['reasons']
if _r == ['서버 · 데이터 통로: apps/desktop/app/parts/shared/api-client.js', '검사 파일 7개: checks/sim-0.js 외 6개']:
    ok += 1
else:
    bad += 1
    print(f'  ✗ 위험도 검사 파일 여럿은 한 줄로 · 맨 뒤: {_r}')
risky('CSP 소문자(http-equiv 는 대소문자 안 가림)', [P('apps/desktop/app/x.html', '<meta http-equiv="content-security-policy" content="frame-src *">')], True, 'CSP')
risky('정규식 안에 쓴 web.app 주소', [P('apps/desktop/app/parts/x.js', r"const RE = /^https:\/\/together-working\.web\.app\//;")], True, 'Firebase 기본 주소')
risky('지운 줄은 안 봄', [{'filename': 'apps/desktop/app/a.js', 'status': 'modified', 'patch': "@@ -1 +1 @@\n-const U = 'https://together-working.web.app';"}], False)
# 저장소 구조(#431) — 옮긴 자리의 고위험 파일이 그대로 높음으로 잡히는가
risky('규칙 파일(firebase/)', [P('firebase/firebase-database-rules.json', '{}')], True, 'Firebase 규칙')
risky('함수(firebase/functions/)', [P('firebase/functions/index.js', 'x')], True, 'Cloud Functions')
risky('앱 메인(apps/desktop/)', [P('apps/desktop/main.js', 'x')], True, 'Electron 메인')
risky('앱 의존성(apps/desktop/package.json)', [P('apps/desktop/package.json', 'x')], True, '의존성')
risky('루트 의존성(package.json)', [P('package.json', 'x')], True, '의존성')
risky('새 모듈(apps/desktop/app/parts/)', [{'filename': 'apps/desktop/app/parts/x/new.js', 'status': 'added', 'patch': '@@ -0,0 +1 @@\n+x'}], True, '새 모듈')
risk.api = real_api

# 판 브랜치만 합친 머리 — 앞 커밋의 승인 · 판정을 이어 받는가(PR 자체 변경이 같을 때만)
O, H, H2 = 'a1' * 20, 'b2' * 20, 'c3' * 20   # O 승인된 커밋 · H 판 브랜치만 합친 머리 · H2 합치며 코드가 달라진 머리
ROW = lambda h: f'| **smoke.js** | 691 | **{h}** |'
def files(code, row='aaaaaaaaaaaa', extra=()):
    return [{'filename': 'app/a.js', 'status': 'modified', 'patch': f'@@ -1,3 +1,3 @@\n ctx\n-old\n+{code}'},
            {'filename': 'checks/CHECKS.md', 'status': 'modified', 'patch': f'@@ -70 +70 @@\n-{ROW("000000000000")}\n+{ROW(row)}'}, *extra]
CMP = {O: files('new'), H: files('new', row='bbbbbbbbbbbb'), H2: files('new2')}
GUARD = [{'filename': '.claude/hooks/ship-gate.py', 'status': 'modified'}]   # 가드 파일을 바꾸는 PR 모양 — 승인이 필요하다
def fake(reviews=(), comments=(), commits=(O, H), cmp=CMP, runs=None, state='open', base='main', files=GUARD, head_ref='harness/x'):   # 기본은 main 으로 가는 하네스 PR 모양
    risk.api = lambda p: [list(reviews)] if '/reviews' in p else [list(comments)] if '/comments' in p else [list(files)] if '/files' in p else [[{'sha': c} for c in commits]] if '/commits' in p else [[]]
    def get(p):
        if '/compare/' in p:
            return {'files': cmp[p.rsplit('...', 1)[1]]}
        if '/check-runs' in p:
            return {'check_runs': runs if runs is not None else [{'name': 'npm run check', 'status': 'completed', 'conclusion': 'success'}]}
        return {'base': {'ref': base}, 'head': {'sha': commits[-1], 'ref': head_ref}, 'state': state}
    risk.get = get
carry = [
    ('합치기만 · 옛 커밋 코멘트 승인', dict(comments=[{'user': U, 'body': '승인 ' + O[:7]}]), H, True),
    ('합치기만 · 옛 커밋 리뷰 승인', dict(reviews=[{'user': U, 'state': 'APPROVED', 'commit_id': O}]), H, True),
    ('합치며 코드가 달라짐', dict(comments=[{'user': U, 'body': '승인 ' + O[:7]}], commits=(O, H2)), H2, False),
    ('승인 없음', dict(), H, False),
    ('남이 단 옛 승인', dict(comments=[{'user': X, 'body': '승인 ' + O[:7]}]), H, False),
    ('PR 에 없는 커밋 승인', dict(comments=[{'user': U, 'body': '승인 ' + 'd4' * 3 + 'd'}]), H, False),
    ('옛 승인 뒤 Request changes', dict(reviews=[{'user': U, 'state': 'CHANGES_REQUESTED', 'commit_id': O}], comments=[{'user': U, 'body': '승인 ' + O[:7]}]), H, False),
    ('compare 파일 300개(못 다 봄)', dict(comments=[{'user': U, 'body': '승인 ' + O[:7]}], cmp={O: [{'filename': f'f{i}', 'status': 'added', 'patch': '+x'} for i in range(300)], H: [{'filename': f'f{i}', 'status': 'added', 'patch': '+x'} for i in range(300)]}), H, False),
    ('해시 줄 말고 CHECKS.md 글이 달라짐', dict(comments=[{'user': U, 'body': '승인 ' + O[:7]}], cmp={O: files('new'), H: files('new', extra=[{'filename': 'checks/CHECKS.md', 'status': 'modified', 'patch': '+| **sim-x.js** | 9 | 손 |'}])}), H, False),
    ('합치며 파일 하나가 더 바뀜', dict(comments=[{'user': U, 'body': '승인 ' + O[:7]}], cmp={O: files('new'), H: files('new', extra=[{'filename': 'b.js', 'status': 'modified', 'patch': '+y'}])}), H, False),
]
MOVED = [{'filename': 'app/a.js', 'status': 'modified', 'patch': '@@ -9,3 +9,3 @@ function deleteAll\n ctx2\n-old\n+new'}, files('new')[1]]
ROWDEL = files('new')[:1] + [{'filename': 'checks/CHECKS.md', 'status': 'modified', 'patch': f'@@ -70 +70 @@\n-{ROW("000000000000")}\n+{ROW("aaaaaaaaaaaa")}\n-| **sim-z.js** | 9 | **abcdefabcdef** |'}]
A7 = dict(comments=[{'user': U, 'body': '승인 ' + O[:7]}])
TWO = lambda a, b: {'filename': 'app/a.js', 'status': 'modified', 'patch': f'@@ -{a},3 +{a},3 @@\n ctx\n-old\n+new\n@@ -{b},3 +{b},3 @@\n ctx2\n-old2\n+new2'}
RULES = lambda n: {'filename': 'firebase-database-rules.json', 'status': 'modified', 'patch': f'@@ -{n},3 +{n},3 @@\n   ".read": "auth != null",\n-  ".write": false\n+  ".write": "auth != null"'}
HOOK = lambda n: {'filename': '.claude/hooks/ship-gate.py', 'status': 'modified', 'patch': f'@@ -{n},3 +{n},3 @@\n ctx\n-old\n+new'}
carry += [
    ('같은 줄을 다른 자리(다른 함수)에', dict(A7, cmp={O: files('new'), H: MOVED}), H, False),
    ('코드 파일이 통째로 밀림(판 브랜치가 위를 고침 — 상대 줄 같음)', dict(A7, cmp={O: files('new'), H: [dict(files('new')[0], patch=files('new')[0]['patch'].replace('-1,3 +1,3', '-41,3 +41,3')), files('new')[1]]}), H, True),
    ('코드 파일 덩어리 사이가 벌어짐(사이에 무언가 낌)', dict(A7, cmp={O: [TWO(1, 20)], H: [TWO(1, 30)]}), H, False),
    ('코드 파일 덩어리 둘이 같이 밀림', dict(A7, cmp={O: [TWO(1, 20)], H: [TWO(11, 30)]}), H, True),
    ('규칙 JSON 은 통째로 밀려도 다시(덩어리 하나는 상대 줄로 자리를 못 잡음)', dict(A7, cmp={O: [RULES(5)], H: [RULES(45)]}), H, False),
    ('CHECKS.md 는 덩어리 사이가 벌어져도 같음(다른 갈래가 표에 줄을 더함)', dict(A7, cmp={O: [files('new')[0], {'filename': 'checks/CHECKS.md', 'status': 'modified', 'patch': f'@@ -70 +70 @@\n-{ROW("000000000000")}\n+{ROW("aaaaaaaaaaaa")}\n@@ -90 +90 @@\n-x\n+y'}],
                                                                       H: [files('new')[0], {'filename': 'checks/CHECKS.md', 'status': 'modified', 'patch': f'@@ -70 +70 @@\n-{ROW("000000000000")}\n+{ROW("bbbbbbbbbbbb")}\n@@ -95 +95 @@\n-x\n+y'}]}), H, True),
    ('가드 파일도 줄 번호 그대로', dict(A7, cmp={O: [HOOK(5)], H: [HOOK(45)]}), H, False),
    ('CHECKS.md 의 다른 해시 줄을 지움', dict(A7, cmp={O: files('new'), H: ROWDEL}), H, False),
    ('다른 파일의 해시 줄 모양 줄은 빼지 않음', dict(A7, cmp={O: [{'filename': 'b.md', 'status': 'modified', 'patch': '@@ -1 +1 @@\n+' + ROW('aaaaaaaaaaaa')}], H: [{'filename': 'b.md', 'status': 'modified', 'patch': '@@ -1 +1 @@\n+' + ROW('bbbbbbbbbbbb')}]}), H, False),
    ('두 커밋 다 바꾼 것 없음', dict(A7, cmp={O: [], H: []}), H, False),
    ('patch 없는 파일(머리 판이 같아도 못 봄)', dict(A7, cmp={O: files('new', extra=[{'filename': 'big.js', 'status': 'modified', 'patch': None, 'sha': 'bX'}]),
                                                    H: files('new', extra=[{'filename': 'big.js', 'status': 'modified', 'patch': None, 'sha': 'bX'}])}), H, False),
    ('코드 파일 앞뒤 글은 같고 @@ 꼬리(함수)만 다름', dict(A7, cmp={O: files('new'), H: [dict(files('new')[0], patch=files('new')[0]['patch'].replace('@@ -1,3 +1,3 @@', '@@ -1,3 +1,3 @@ function deleteAll')), files('new')[1]]}), H, True),
    ('규칙 JSON 은 @@ 꼬리만 달라도 다시', dict(A7, cmp={O: [RULES(5)], H: [dict(RULES(5), patch=RULES(5)['patch'].replace(' @@\n', ' @@ "rooms"\n', 1))]}), H, False),
]
B = 'e5' * 20   # 승인이 두 번 — O 승인 → B 코드 고침 · 승인 → H 는 B 에 합치기만: 가장 최근 승인(B)과 견준다
carry += [('승인 두 번 · 최근 승인과 견줌', dict(comments=[{'user': U, 'body': '승인 ' + O[:7]}, {'user': U, 'body': '승인 ' + B[:7]}], commits=(O, B, H),
                                           cmp={O: files('old'), B: files('new'), H: files('new', row='bbbbbbbbbbbb')}), H, True)]
risk._same.clear()
for name, kw, head, want in carry:
    kw = dict(kw)
    risk._same.clear()
    fake(commits=kw.pop('commits', (O, head)), **kw)
    got = risk.owner_approved(395, head)
    if got == want:
        ok += 1
    else:
        bad += 1
        print(f'  ✗ 이어 받기 {name}: {got}(기대 {want})')

# 기준선 json — 합친 뒤 다시 쓴 숫자가 «옛 머리 · 합친 판 브랜치» 어느 쪽보다 느슨하지 않으면 같은 변경
import base64 as _b64
MB = 'f6' * 20   # H 가 합친 판 브랜치 커밋
BL = 'checks/app-size-baseline.json'
def bl_case(name, old_v, base_v, new_v, want, new_base=MB, missing_new=False):
    risk._same.clear()
    blobs = {O: old_v, MB: base_v, H: None if missing_new else new_v}
    cmp = {O: files('new', extra=[{'filename': BL, 'status': 'modified', 'patch': '@@ -1 +1 @@\n-a\n+b'}]),
           H: files('new', extra=[{'filename': BL, 'status': 'modified', 'patch': '@@ -1 +1 @@\n-a\n+c'}])}
    fake(commits=(O, H), cmp=cmp, comments=[{'user': U, 'body': '승인 ' + O[:7]}])
    inner = risk.get
    def get(p):
        if '/compare/' in p:
            return dict(inner(p), merge_base_commit=({'sha': new_base} if new_base else {}) if p.endswith(H) else {'sha': 'x'})
        if '/contents/' in p:
            v = blobs.get(p.rsplit('ref=', 1)[1])
            if v is None:
                raise RuntimeError('gh api: Not Found (HTTP 404)')
            return {'content': _b64.b64encode(json.dumps(v).encode()).decode()}
        return inner(p)
    risk.get = get
    global ok, bad
    got = risk.owner_approved(395, H)
    if got == want:
        ok += 1
    else:
        bad += 1
        print(f'  ✗ 기준선 이어 받기 {name}: {got}(기대 {want})')
F = lambda cap, secs=('가',): {'files': {'app.js': {'cap': cap, 'lines': cap - 100, 'sections': list(secs)}}}
bl_case('둘 다 줄였고 합친 값은 더 작음', F(900), F(950), F(850), True)
bl_case('합친 값이 판 브랜치 값과 같음', F(900), F(950), F(950), True)
bl_case('합친 값이 양쪽보다 큼(상한을 올림)', F(900), F(950), F(960), False)
bl_case('구역 목록이 둘의 합 안', F(900, ('가',)), F(950, ('나',)), F(900, ('가', '나')), True)
bl_case('구역 목록에 새 이름', F(900), F(950), F(900, ('가', '새 구역')), False)
bl_case('새 칸이 생김', F(900), F(950), dict(F(900), extra=1), False)
bl_case('합친 머리에 기준선이 없음', F(900), F(950), None, False, missing_new=True)
bl_case('합친 판 브랜치 커밋을 모름', F(900), F(950), F(850), False, new_base=None)

# 가드 판정 이어 받기 — 머리에 tw/confirm · tw/verify 가 없어도 앞 커밋에 있고 PR 자체 변경이 같으면 머지 길을 연다
import importlib.util, io, contextlib
spec = importlib.util.spec_from_file_location('ship_gate', G)
gate = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gate)
sys.modules['risk'] = risk
GOOD = json.dumps([{'context': 'tw/confirm', 'state': 'success'}, {'context': 'tw/verify', 'state': 'success'}])
for name, head, passed_on, want in (('합치기만 · 앞 커밋 통과', H, O, True), ('합치며 달라짐 · 앞 커밋 통과', H2, O, False),
                                    ('아무 커밋도 통과 없음', H, None, False), ('머리가 통과', H, H, True)):
    fake(commits=(O, head))
    risk._same.clear()
    gate.run = lambda *a, h=head, ps=passed_on, **k: h if a[-1] == '.head.sha' else (GOOD if ps and f'/commits/{ps}/' in a[2] else '[]')
    got = gate.gate_ok(395)[0]
    if got == want:
        ok += 1
    else:
        bad += 1
        print(f'  ✗ 가드 판정 이어 받기 {name}: {got}(기대 {want})')

# 머지 가드 — 승인 여부는 바뀐 파일(가드 파일)이 정한다
# 승인은 가드 파일을 바꾸는 PR 만 — base 와 상관없이 · 지우기 · 이름 바꾸기도
for name, fl, base, want in (
        ('가드(ship-gate.py)를 바꿈', GUARD, 'release/0.12.0', True),
        ('위험도 판정(risk.py)을 바꿈 · main', [{'filename': '.claude/hooks/risk.py', 'status': 'modified'}], 'main', True),
        ('훅 설정(settings.json)을 바꿈', [{'filename': '.claude/settings.json', 'status': 'modified'}], 'main', True),
        ('가드를 지움', [{'filename': '.claude/hooks/ship-gate.py', 'status': 'removed'}], 'main', True),
        ('가드를 가드 밖 이름으로 옮김', [{'filename': 'old/ship-gate.py', 'previous_filename': '.claude/hooks/ship-gate.py', 'status': 'renamed'}], 'main', True),
        ('승인 명령 scripts/approve.js', [{'filename': 'scripts/approve.js'}], 'release/0.12.0', True),
        ('훅 폴더에 새 파일(표준 모듈 이름으로 가리기)', [{'filename': '.claude/hooks/shlex.py', 'status': 'added'}], 'main', True),
        ('settings.local.json 을 올림(훅 끄기)', [{'filename': '.claude/settings.local.json', 'status': 'added'}], 'release/0.12.0', True),
        ('세션 시작 훅 스크립트', [{'filename': '.claude/hooks/session-start.sh'}], 'main', True),
        ('훅이 돌리는 scripts/todo.js', [{'filename': 'scripts/todo.js'}], 'release/0.12.0', True),
        ('컨펌자 지침', [{'filename': '.claude/agents/tw-confirmer.md'}], 'main', True),
        ('/ship 안내서', [{'filename': '.claude/skills/ship/SKILL.md'}], 'main', True),
        ('시험 파일 · 다른 스킬 · 역할 문서만', [{'filename': '.claude/hooks/test_hooks.py'}, {'filename': '.claude/skills/todo/SKILL.md'}, {'filename': '.claude/roles/_공통.md'}], 'main', False),
        ('앱 · 규칙 · main.js — 높음이어도', [{'filename': 'firebase/firebase-database-rules.json'}, {'filename': 'apps/desktop/main.js'}], 'release/0.12.0', False)):
    fake(base=base, files=fl)
    got = risk.needs_owner(395)
    if got == want:
        ok += 1
    else:
        bad += 1
        print(f'  ✗ 승인 범위 {name}: {got}')
fake(files=[{'filename': 'a.js'}])
real_get2 = risk.get
risk.get = lambda p, g=real_get2: dict(g(p), changed_files=3001) if p.endswith('/pulls/395') else g(p)
if risk.needs_owner(395) is True:
    ok += 1
else:
    bad += 1
    print('  ✗ 승인 범위 파일 목록이 잘림(3000개) → 승인')
risk.get = real_get2
SET = json.load(open(os.path.join(HERE, '..', 'settings.json'), encoding='utf-8'))
PY_HOOKS = [h['command'] for ev in SET.get('hooks', {}).values() for blk in ev for h in blk.get('hooks', []) if 'python3' in h.get('command', '')]
if PY_HOOKS and all(' -I' in c for c in PY_HOOKS):
    ok += 1
else:
    bad += 1
    print('  ✗ settings.json 의 파이썬 훅이 모두 python3 -I(격리)가 아니다:', [c for c in PY_HOOKS if ' -I' not in c])
if 'npm install' in open(os.path.join(HERE, 'session-start.sh'), encoding='utf-8').read() and '--ignore-scripts' in open(os.path.join(HERE, 'session-start.sh'), encoding='utf-8').read():
    ok += 1
else:
    bad += 1
    print('  ✗ 세션 시작 훅의 npm install 이 --ignore-scripts 가 아니다')
real_gate_ok = gate.gate_ok
def gate_case(name, fl, approved_comment, want_deny):
    global ok, bad
    fake(commits=(O, H), files=fl, comments=[{'user': U, 'body': '승인 ' + H[:7]}] if approved_comment else [])
    real_assess = risk.assess
    risk.assess = lambda pr, files=None: {'high': True, 'reasons': ['시험']}
    gate.gate_ok = lambda pr: (True, '')
    gate.run = lambda *a, **k: H
    buf = io.StringIO()
    try:
        with contextlib.redirect_stdout(buf):
            gate.check_merge(['gh', 'pr', 'merge', '395'])
    except SystemExit:
        pass
    risk.assess = real_assess
    denied = '"deny"' in buf.getvalue()
    if denied == want_deny:
        ok += 1
    else:
        bad += 1
        print(f'  ✗ 머지 가드 {name}: {"막음" if denied else "통과"}')
gate_case('가드 파일 안 바꿈 · 높음 · 승인 없음 → 통과', [{'filename': 'firebase/firebase-database-rules.json'}], False, False)
gate_case('가드 파일 바꿈 · 승인 없음 → 막음', GUARD, False, True)
gate_case('가드 파일 바꿈 · 승인 → 통과', GUARD, True, False)
# 웹 관리자 길 — admin 으로 가는 PR · admin → main 합치기는 main 에 없는 것으로 apps/admin/ 안만(main...머리 를 견준다 · base 로 본다)
WA, APP = [{'filename': 'apps/admin/src/a.tsx'}], [{'filename': 'apps/admin/src/a.tsx'}, {'filename': 'app/parts/app.js'}]
for name, base, ref, own, want in (
        ('admin 으로 · apps/admin 만', 'admin', 'feat/x', WA + [{'filename': 'apps/admin/tests/a.test.ts'}], []),
        ('admin 으로 · 앱 파일이 섞임', 'admin', 'feat/x', APP, ['app/parts/app.js']),
        ('admin 으로 · 밖에서 apps/admin 으로 옮김', 'admin', 'feat/x', [{'filename': 'apps/admin/x.js', 'previous_filename': 'app/x.js'}], ['app/x.js']),
        ('admin 으로 · 옛 자리 web-admin/ 에 더함 → 밖', 'admin', 'feat/x', [{'filename': 'web-admin/src/a.tsx'}], ['web-admin/src/a.tsx']),
        ('admin 으로 main 합쳐 받기 · main 에 없는 것은 apps/admin 만', 'admin', 'chore/merge-main', WA, []),
        ('admin → main 합치기 · apps/admin 만', 'main', 'admin', WA, []),
        ('admin → main 합치기 · 앱 파일이 섞임', 'main', 'admin', APP, ['app/parts/app.js']),
        ('hotfix/* → main · 앱 파일', 'main', 'hotfix/x', APP, []),
        ('harness/* → main', 'main', 'harness/x', [{'filename': '.claude/hooks/ship-gate.py'}], []),
        ('판 내기 release/* → main', 'main', 'release/0.12.3', APP, []),
        ('판으로 가는 PR · 앱 파일', 'release/0.12.3', 'fix/x', APP, [])):
    fake(files=APP, head_ref=ref, base=base, cmp={H: own})   # PR 파일(main 을 합쳐 받으면 앱 파일이 실린다)이 아니라 main...머리 로 본다
    got = risk.admin_outside(395)
    if got == want:
        ok += 1
    else:
        bad += 1
        print(f'  ✗ 웹 관리자 범위 {name}: {got}')
fake(head_ref='feat/x', base='admin', cmp={H: [{'filename': f'apps/admin/f{i}'} for i in range(risk.COMPARE_MAX)]})
if risk.admin_outside(395) == ['(파일 목록을 다 못 봄)']:
    ok += 1
else:
    bad += 1
    print('  ✗ 웹 관리자 범위 견줄 파일이 잘림(300개) → 못 봄')
fake(files=WA, head_ref='feat/x', base='admin')
risk.get = lambda p: (_ for _ in ()).throw(RuntimeError('gh api 실패(시험)'))
try:
    risk.admin_outside(395)
    bad += 1
    print('  ✗ 웹 관리자 범위: PR 을 못 읽었는데 빈 목록(통과)으로 돌려줌 — 던져야 가드가 막는다')
except RuntimeError:
    ok += 1
# main 은 낸 것만 — hotfix/ · harness/ · release/ · admin 합치기 말고는 막는다(웹 관리자 작업도 이제 admin 으로)
for name, base, ref, want in (('웹 관리자 작업 → main', 'main', 'feat/x', True), ('옛 admin/* → main', 'main', 'admin/x', True),
                              ('admin → main 합치기', 'main', 'admin', False), ('hotfix/*', 'main', 'hotfix/x', False), ('harness/*', 'main', 'harness/x', False),
                              ('판 내기', 'main', 'release/0.12.3', False), ('admin 으로 가는 작업', 'admin', 'feat/x', False), ('판으로', 'release/0.12.3', 'fix/x', False)):
    fake(head_ref=ref, base=base)
    got = risk.main_closed(395)
    if got == want:
        ok += 1
    else:
        bad += 1
        print(f'  ✗ main 이 받는 PR {name}: {got}')
def admin_case(name, ref, fl, want_deny, approved=False, word='', base='admin', own=None):
    global ok, bad
    fake(commits=(O, H), files=fl, head_ref=ref, base=base, cmp={H: fl if own is None else own}, comments=[{'user': U, 'body': '승인 ' + H[:7]}] if approved else [])
    gate.gate_ok = lambda pr: (True, '')
    gate.run = lambda *a, **k: H
    buf = io.StringIO()
    try:
        with contextlib.redirect_stdout(buf):
            gate.check_merge(['gh', 'pr', 'merge', '395'])
    except SystemExit:
        pass
    out = buf.getvalue()
    denied = '"deny"' in out
    if denied == want_deny and (not word or word in out):
        ok += 1
    else:
        bad += 1
        print(f'  ✗ 머지 가드 {name}: {"막음" if denied else "통과"}{" · 문구에 «" + word + "» 없음" if word and word not in out else ""}')
admin_case('admin 으로 · apps/admin 만 → 통과', 'feat/x', [{'filename': 'apps/admin/src/a.tsx'}], False)
admin_case('admin 으로 · 앱 파일 섞임 → 막음', 'feat/x', [{'filename': 'apps/admin/src/a.tsx'}, {'filename': 'main.js'}], True, word='apps/admin/ 밖을 바꾼다')
admin_case('admin 으로 main 합쳐 받기(앱 파일은 main 에 있음) → 통과', 'chore/merge-main', [{'filename': 'apps/admin/src/a.tsx'}, {'filename': 'app/parts/app.js'}], False, own=[{'filename': 'apps/admin/src/a.tsx'}])
admin_case('admin → main 합치기 · 높음 · 승인 없음 → 통과(이미 내보냄)', 'admin', [{'filename': 'apps/admin/src/shared/api/db.ts', 'status': 'modified'}], False, base='main')
admin_case('웹 관리자 작업을 main 으로 → 막음', 'feat/x', [{'filename': 'apps/admin/src/a.tsx'}], True, word='main 이 받는 PR 이 아니다', base='main')
admin_case('옛 admin/* 를 main 으로 → 막음', 'admin/x', [{'filename': 'apps/admin/src/a.tsx'}], True, word='main 이 받는 PR 이 아니다', base='main')
# 웹 관리자 길의 위험도 높음(데이터 접근)은 머지 전 승인 — 판을 거치지 않아 «내보내기 전 한 장» 에 안 나온다
DB = [{'filename': 'apps/admin/src/shared/api/db.ts', 'status': 'modified'}]
admin_case('admin 으로 · 데이터 접근(높음) · 승인 없음 → 막음', 'feat/x', DB, True, word='웹 관리자 길')
admin_case('admin 으로 · 데이터 접근(높음) · 승인 → 통과', 'feat/x', DB, False, approved=True)
MAINMIX = [{'filename': 'firebase-database-rules.json', 'status': 'modified', 'patch': '+x'}, {'filename': 'functions/a.js', 'status': 'modified', 'patch': '+x'},
           {'filename': 'apps/admin/src/widgets/a/ui/A.tsx', 'status': 'modified', 'patch': '+x'}]   # main 을 합쳐 받아 PR 파일엔 규칙 · 함수가 실림
admin_case('main 합쳐 받기 · 자기 변경은 화면만 → 승인 없이 통과', 'chore/merge-main', MAINMIX, False, own=MAINMIX[2:])
admin_case('main 합쳐 받기 · 자기 변경에 db.ts → 승인 필요', 'chore/merge-main', MAINMIX + DB, True, word='웹 관리자 길', own=MAINMIX[2:] + DB)
admin_case('admin 에 앞 PR 의 db.ts 가 있음 · 이 PR 은 화면만 → 승인 없이 통과', 'feat/x', MAINMIX[2:], False, own=MAINMIX[2:] + DB)
admin_case('admin 으로 · 견줄 파일 300개(못 봄) → 막음', 'feat/x', WA, True, own=[{'filename': f'apps/admin/f{i}', 'patch': '+x'} for i in range(risk.COMPARE_MAX)])
admin_case('admin 으로 · 화면만(낮음) · 승인 없음 → 통과', 'feat/x', [{'filename': 'apps/admin/src/widgets/a/ui/A.tsx', 'status': 'modified'}], False)
admin_case('하네스 · 가드 파일 · 승인 없음 → 막음(가드 문구)', 'harness/x', GUARD, True, word='가드 자리(', base='main')
real_assess3 = risk.assess
risk.assess = lambda pr, files=None: (_ for _ in ()).throw(RuntimeError('assess 실패(시험)'))   # 파일 · PR 은 읽히고 위험도만 못 읽음
admin_case('admin 으로 · 위험도를 못 읽음 → 막음', 'feat/x', [{'filename': 'apps/admin/src/a.tsx'}], True, word='읽지 못해')
risk.assess = real_assess3
for name, ref, base, fl, want in (('admin 으로 · 높음', 'feat/x', 'admin', DB, True), ('admin 으로 · 낮음', 'feat/x', 'admin', [{'filename': 'apps/admin/src/a.tsx'}], False),
                                  ('admin → main 합치기 · 높음(이미 내보냄)', 'admin', 'main', DB, False),
                                  ('판으로 가는 PR · 높음(내보내기 전 한 장이 본다)', 'fix/x', 'release/0.12.3', DB, False),
                                  ('하네스 · 가드 파일', 'harness/x', 'main', GUARD, True)):
    fake(files=fl, head_ref=ref, base=base, cmp={H: fl})
    got = risk.must_approve(395)
    if got == want:
        ok += 1
    else:
        bad += 1
        print(f'  ✗ 승인 필요 {name}: {got}')
fake(files=WA, head_ref='feat/x', base='admin', cmp={H: [{'filename': f'apps/admin/f{i}', 'patch': '+x'} for i in range(risk.COMPARE_MAX)]})
if risk.must_approve(395):
    ok += 1
else:
    bad += 1
    print('  ✗ 승인 필요: 자기 변경을 못 다 봤는데(300개) 승인 없이')
# 직접 push 막기는 risk.ADMIN_BRANCH 를 따른다 — 이름을 바꾸면 새 이름이 막히고 옛 이름은 풀린다
real_admin = risk.ADMIN_BRANCH
risk.ADMIN_BRANCH = 'admin2'
if gate.protected('admin2') and not gate.protected('admin') and gate.protected('main') and gate.protected('release/1.0.0') and not gate.protected('release/'):
    ok += 1
else:
    bad += 1
    print('  ✗ 보호 브랜치가 risk.ADMIN_BRANCH 를 따르지 않음')
risk.ADMIN_BRANCH = real_admin
# 브랜치 따기 — 웹 관리자 작업은 이름과 상관없이 admin 에서 · main 에서는 hotfix/ · harness/ 만 · 다른 이름은 판 브랜치에서
for name, br, start, want_deny in (('웹 관리자 작업 · admin 에서', 'feat/x', 'origin/admin', False), ('refs 로 admin 에서', 'fix/y', 'refs/remotes/origin/admin', False),
                                    ('옛 admin/* · main 에서', 'admin/x', 'origin/main', True), ('fix/* · main 에서', 'fix/x', 'origin/main', True),
                                    ('harness/* · main 에서', 'harness/x', 'origin/main', False), ('admin- 로 시작하는 다른 브랜치에서', 'feat/x', 'origin/admin-old', True),
                                    ('판에서', 'feat/x', 'origin/release/0.12.3', False)):
    buf = io.StringIO()
    try:
        with contextlib.redirect_stdout(buf):
            gate.check_new_branch('.', br, start)
    except SystemExit:
        pass
    denied = '"deny"' in buf.getvalue()
    if denied == want_deny:
        ok += 1
    else:
        bad += 1
        print(f'  ✗ 브랜치 따기 {name}: {"막음" if denied else "통과"}')
gate.gate_ok = real_gate_ok

# 릴리스 직전 한 장 — 판에 머지된 PR 중 높음만
PULLS = [{'number': 1, 'title': '높은 것', 'merged_at': '2026-10-20T01:00:00Z'}, {'number': 2, 'title': '낮은 것', 'merged_at': '2026-10-20T02:00:00Z'},
         {'number': 3, 'title': '닫기만', 'merged_at': None}]
risk.api = lambda p: [PULLS] if 'state=closed' in p else [[]]
real_assess = risk.assess
risk.assess = lambda n: {'high': n == 1, 'reasons': ['규칙'] if n == 1 else []}
total, rows = risk.release_summary('release/0.12.0')
risk.assess = real_assess
if total == 2 and [r[0] for r in rows] == [1]:
    ok += 1
else:
    bad += 1
    print(f'  ✗ 릴리스 요약: {total} {rows}')

# 가드 — 이어 받기를 읽다 API 가 실패하면 막는다(맨 아래 «가드 오류면 통과» 로 새지 않게)
fake(commits=(O, H))
gate.run = lambda *a, **k: H if a[-1] == '.head.sha' else '[]'
def boom2(*a, **k):
    raise RuntimeError('gh api 실패(시험)')
risk.api, risk.get = boom2, boom2
buf = io.StringIO()
try:
    with contextlib.redirect_stdout(buf):
        gate.check_merge(['gh', 'pr', 'merge', '395'])
except SystemExit:
    pass
if '"deny"' in buf.getvalue() and '읽지 못해' in buf.getvalue():
    ok += 1
else:
    bad += 1
    print('  ✗ 가드 이어 받기: API 실패인데 막지 않음')

# 기다리기(risk.py --wait) — 승인 · CI 를 세션이 지켜보다 알린다
naps = []
def waiting(name, want_code, want_word, high=True, steps=(), **kw):   # high = 승인이 필요한가(가드 파일) · 함수면 그때 머리 커밋으로 정한다
    seq = list(steps)
    def nap(_):
        naps.append(1)
        if seq:
            fake(**seq.pop(0))
    fake(**kw)
    risk._same.clear()
    real_needs = risk.needs_owner
    if high is not None:   # None 이면 진짜 판정(웹 관리자 길 높음까지) 그대로
        risk.needs_owner = lambda pr: high(risk.get('pulls')['head']['sha']) if callable(high) else high
    code, msg = risk.wait(395, limit=60, every=15, sleep=nap)
    risk.needs_owner = real_needs
    global ok, bad
    if code == want_code and want_word in msg:
        ok += 1
    else:
        bad += 1
        print(f'  ✗ 기다리기 {name}: {code} {msg}')
APPR = [{'user': U, 'body': '승인 ' + H[:7]}]
waiting('승인 · CI 초록', 0, '머지할 차례', commits=(O, H), comments=APPR)
waiting('승인이 나중에 달림', 0, '머지할 차례', commits=(O, H), steps=[dict(commits=(O, H)), dict(commits=(O, H), comments=APPR)])
waiting('승인 없음 — 시간 끝', 1, '끝나지 않음', commits=(O, H))
waiting('가드 파일을 안 바꾸면 승인 없이 CI 만', 0, '머지할 차례', high=False, commits=(O, H))
ADB = [{'filename': 'apps/admin/src/shared/api/db.ts', 'status': 'modified'}]   # 웹 관리자 길 · 데이터 접근(높음)
waiting('웹 관리자 길 높음 · 승인 없음 — 시간 끝', 1, '끝나지 않음', high=None, commits=(O, H), files=ADB, head_ref='feat/x', base='admin', cmp={H: ADB})
waiting('웹 관리자 길 높음 · 승인 → 머지할 차례', 0, '머지할 차례', high=None, commits=(O, H), files=ADB, head_ref='feat/x', base='admin', comments=APPR, cmp={H: ADB})
waiting('웹 관리자 길 낮음 · 승인 없이 CI 만', 0, '머지할 차례', high=None, commits=(O, H), files=[{'filename': 'apps/admin/src/a/ui/A.tsx', 'status': 'modified'}], head_ref='feat/x', base='admin', cmp={H: [{'filename': 'apps/admin/src/a/ui/A.tsx', 'status': 'modified'}]})
waiting('CI 도는 중 — 끝나면', 0, '머지할 차례', commits=(O, H), comments=APPR, runs=[{'name': 'npm run check', 'status': 'in_progress'}],
        steps=[dict(commits=(O, H), comments=APPR)])
waiting('CI 빨강', 1, 'CI 빨강: npm run check', commits=(O, H), comments=APPR, runs=[{'name': 'npm run check', 'status': 'completed', 'conclusion': 'failure'}])
waiting('PR 이 닫힘', 1, '열려 있지 않다', commits=(O, H), state='closed')
waiting('CI 아직 하나도 없음', 1, '끝나지 않음', commits=(O, H), comments=APPR, runs=[])
waiting('새 커밋이 오르면 다시 본다(가드 파일을 바꾸는 커밋이 더해짐)', 1, '끝나지 않음', high=lambda sha: sha == H, commits=(O, O), runs=[{'name': 'c', 'status': 'in_progress'}],
        steps=[dict(commits=(O, H))])
def flaky(name, want_code, want_word, fails):
    n = [0]
    real_get = risk.get
    def get(p):
        if n[0] < fails:
            n[0] += 1
            raise RuntimeError('gh api 순간 실패(시험)')
        return real_get(p)
    risk.get = get
    risk.assess = lambda pr, files=None: {'high': True, 'reasons': []}
    code, msg = risk.wait(395, limit=60, every=15, sleep=lambda _: None)
    global ok, bad
    if code == want_code and want_word in msg:
        ok += 1
    else:
        bad += 1
        print(f'  ✗ 기다리기 {name}: {code} {msg}')
fake(commits=(O, H), comments=APPR); flaky('한 번 읽기 실패는 넘기고 다음 바퀴', 0, '머지할 차례', 1)
fake(commits=(O, H), comments=APPR); flaky('계속 실패면 끝에 알림', 1, '읽기 실패', 99)

# 머지 가드 — 위험도 · 승인을 못 읽으면(GitHub API 실패) 막는가
import importlib.util, io, contextlib
spec = importlib.util.spec_from_file_location('ship_gate', G)
gate = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gate)
gate.gate_ok = lambda pr: (True, '')
gate.run = lambda *a, **k: S
def boom(pr):
    raise RuntimeError('gh api 실패(시험)')
risk.assess = boom
real_api = risk.api
risk.api = lambda p: boom(p)   # 바뀐 파일 목록을 못 읽음
buf = io.StringIO()
try:
    with contextlib.redirect_stdout(buf):
        gate.check_merge(['gh', 'pr', 'merge', '395'])
except SystemExit:
    pass
if '"deny"' in buf.getvalue():
    ok += 1
else:
    bad += 1
    print('  ✗ 머지 가드: API 실패인데 막지 않음')

# 세션 시작 hook(role-start.py) — 역할 지침 · 판 요약을 언제 붙이나
spec = importlib.util.spec_from_file_location('role_start', os.path.join(HERE, 'role-start.py'))
rs = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rs)
ROLES = {'_공통': '공통글', '서버담당': '서버글', '질문': '질문글'}
FACTS = {'notes': [], 'releases': {'0.12.0': {'ahead': 2, 'subjects': ['feat: 가']}, '0.13.0': {'ahead': 1, 'subjects': ['fix: 나']}},
         'prs': [{'number': 7, 'title': '판 PR', 'head': 'fix/a', 'base': 'release/0.12.0', 'draft': True, 'owner': 'grk', 'files': ['app/a.js', 'checks/']},
                 {'number': 8, 'title': '하네스 PR', 'head': 'harness/b', 'base': 'main', 'draft': False, 'owner': '', 'files': ['checks/sim-x.js']},
                 {'number': 9, 'title': '관리자 PR', 'head': 'feat/c', 'base': 'admin', 'draft': False, 'owner': '', 'files': ['apps/admin/src/a.tsx']}],
         'issues': [{'number': 12, 'title': '피부가 투명해짐'}],
         'overlaps': [('0.12.0', '0.13.0', ['app/parts/app.js'])]}
def boom_gather():
    raise RuntimeError('fetch 실패(시험)')
BODY = ('할 일: 없음\n담당: 서버 세션 <!-- 이름 -->\n\n## 무엇을\n- `app/b.js` 는 여기 말고\n\n## 건드리는 파일\n<!-- 예) `app/x.js` -->\n'
        '- `app/a.js` · `app/parts/room/`\n- docs/README.md\n- `app/a.js`\n\n## 왜\n- `app/c.js`\n')
role_cases = [
    # (이름, 실제 값, 기대 값)
    ('역할 이름 → 공통 + 역할', rs.role_text('서버담당', ROLES), '공통글\n\n서버글'),
    ('앞뒤 공백 이름', rs.role_text(' 서버담당 ', ROLES), '공통글\n\n서버글'),
    ('NFD 로 조합된 이름', rs.role_text(__import__('unicodedata').normalize('NFD', '서버담당'), ROLES), '공통글\n\n서버글'),
    ('이름 없음', rs.role_text('', ROLES), None),
    ('None 이름', rs.role_text(None, ROLES), None),
    ('모르는 이름', rs.role_text('아무개', ROLES), None),
    ('공통 파일 이름은 역할 아님', rs.role_text('_공통', ROLES), None),
    ('공통 파일이 없으면 역할 글만', rs.role_text('서버담당', {'서버담당': '서버글'}), '서버글'),
    ('판 묻기: main 새 세션', rs.needs_pick('서버담당', 'main', 'startup'), True),
    ('판 묻기: 이름 없는 세션도', rs.needs_pick(None, 'main', 'startup'), True),
    ('판 묻기: /clear', rs.needs_pick(None, 'release/0.12.0', 'clear'), True),
    ('판 묻기: 떨어진 HEAD', rs.needs_pick(None, '', 'startup'), True),
    ('판 묻기: admin(웹 관리자 정본) 위', rs.needs_pick(None, 'admin', 'startup'), True),
    ('판 안 물음: 작업 브랜치 위', rs.needs_pick('서버담당', 'fix/a', 'startup'), False),
    ('판 안 물음: 질문 세션', rs.needs_pick('질문', 'main', 'startup'), False),
    ('판 안 물음: resume', rs.needs_pick('서버담당', 'main', 'resume'), False),
    ('판 안 물음: compact', rs.needs_pick(None, 'main', 'compact'), False),
    ('diff 이름: -z 로 나눔 · 한글 · 공백 경로 그대로', rs.names('a.js\0앱/한 글.md\0'), ['a.js', '앱/한 글.md']),
    ('diff 이름: 빈 출력', rs.names(''), []),
    ('건드리는 파일: 그 칸만 · 백틱 · 목록 글 · 주석 빼고 · 중복 한 번', rs.declared_files(BODY), ['app/a.js', 'app/parts/room/', 'docs/README.md']),
    ('건드리는 파일: 칸 없음', rs.declared_files('## 무엇을\n- `a.js`\n'), []),
    ('건드리는 파일: 빈 본문', rs.declared_files(None), []),
    ('건드리는 파일: «없음» · 줄긋기는 파일 아님', rs.declared_files('## 건드리는 파일\n- 없음\n- ---\n- 해당 없음\n- `a.js`\n'), ['a.js']),
    ('건드리는 파일: 주석만 남은 틀', rs.declared_files('## 건드리는 파일\n<!-- 예) `app/x.js` -->\n\n## 왜\n'), []),
    ('담당: 주석 빼고', rs.owner(BODY), '서버 세션'),
    ('담당: 틀 그대로(주석뿐)', rs.owner('담당: <!-- 세션 이름 -->\n'), ''),
    ('담당: 줄 없음', rs.owner(None), ''),
    ('PR 겹침: 같은 파일 · 폴더 아래', rs.pr_overlaps([{'number': 1, 'files': ['a.js', 'app/room/']}, {'number': 2, 'files': ['a.js', 'app/room/x.js']}, {'number': 3, 'files': ['b.js']}]),
     [(1, 2, ['a.js', 'app/room/', 'app/room/x.js'])]),
    ('PR 겹침: 이름이 앞만 같은 파일은 아님', rs.pr_overlaps([{'number': 1, 'files': ['app/a.js']}, {'number': 2, 'files': ['app/a.jsx']}]), []),
    ('PR 겹침: 파일 없는 PR', rs.pr_overlaps([{'number': 1}, {'number': 2, 'files': ['a']}]), []),
    ('겹침: 같은 파일만', rs.overlaps({'0.12.0': ['a', 'b'], '0.13.0': ['b', 'c'], '0.14.0': ['d']}), [('0.12.0', '0.13.0', ['b'])]),
    ('겹침: 판 하나', rs.overlaps({'0.12.0': ['a']}), []),
    ('자르기: 상한 그대로', rs.cut('가' * 60), '가' * 60),
    ('자르기: 넘치면 …', rs.cut('가' * 61), '가' * 59 + '…'),
    ('build: resume 은 역할만', rs.build('서버담당', 'resume', 'main', ROLES, boom_gather), '공통글\n\n서버글'),
    ('build: 작업 브랜치 · 모르는 이름 → 없음', rs.build('아무개', 'startup', 'fix/a', ROLES, boom_gather), None),
    ('build: 질문 세션은 요약 없이 역할만', rs.build('질문', 'startup', 'main', ROLES, boom_gather), '공통글\n\n질문글'),
]
for name, got, want in role_cases:
    if got == want:
        ok += 1
    else:
        bad += 1
        print(f'  ✗ 시작 hook: {name} — {got!r} (기대 {want!r})')

def has(name, text, *parts, absent=()):
    global ok, bad
    miss = [p for p in parts if p not in text] + [f'(없어야 함) {p}' for p in absent if p in text]
    if miss:
        bad += 1
        print(f'  ✗ 시작 hook: {name} — 빠짐 {miss}')
    else:
        ok += 1

t = rs.build('서버담당', 'startup', 'main', ROLES, boom_gather)
has('모으기 실패 → 못 불러옴 + 판 질문', t, '서버글', '요약을 못 불러옴', 'fetch 실패(시험)', '어느 버전에 나갈 작업')
t = rs.render(FACTS)
has('요약: 판마다 PR · 검토중 이슈 · 겹침', t, '### release/0.12.0', '### release/0.13.0', '열린 PR #7 [초안] 판 PR (fix/a · 담당 grk · 파일 2개)',
    '열린 PR 없음', '### 판 밖', '열린 PR #8 → main 하네스 PR (harness/b · 파일 1개)', '- #12 피부가 투명해짐', '#7 ↔ #8: checks/, checks/sim-x.js',
    'release/0.12.0 ↔ release/0.13.0: app/parts/app.js', '### admin — 웹 관리자', '열린 PR #9 관리자 PR (feat/c · 파일 1개)',
    absent=('#8 → main [초안]', '담당  ·', '#9 → admin'))
t = rs.render(dict(FACTS, issues=None))
has('요약: 이슈 못 읽음 ≠ 없음', t, '### 검토중', '- 못 읽음', absent=('#12',))
t = rs.render(dict(FACTS, issues=[]))
has('요약: 검토중 이슈 없음', t, '### 검토중', '- 없음')
t = rs.render(dict(FACTS, prs=None, notes=['열린 PR 을 못 읽음']))
has('요약: PR 못 읽음 ≠ 열린 PR 없음', t, '⚠️ 열린 PR 을 못 읽음', absent=('열린 PR 없음', '열린 PR #', 'PR 끼리 겹치는'))
t = rs.render({'notes': [], 'releases': {}, 'prs': [], 'issues': []})
has('요약: 판 없음', t, '열린 판 브랜치(`release/*`)가 없다', '### admin — 웹 관리자', '- 열린 PR 없음', absent=('판끼리',))
t = rs.render(dict(FACTS, releases={'0.12.0': FACTS['releases']['0.12.0']}, overlaps=[]))
has('요약: 판 하나면 겹침 칸 없음', t, '### release/0.12.0', absent=('판끼리 겹치는',))

# 시간 예산 — 명령 하나에 5초씩 걸리는 셈으로 시계를 돌려, 예산을 넘으면 거기서 멈추고 «못 읽음» 을 남기는가
class FakeTime:
    now = 0.0
    @classmethod
    def monotonic(cls):
        return cls.now
calls = []
def slow_sh(args, cwd, timeout=10):
    calls.append((args[1], timeout))
    FakeTime.now += 5
    if args[1] == 'for-each-ref':
        return 'origin/release/0.12.0\norigin/release/0.13.0\n'
    return '1\n' if args[1] == 'rev-list' else ''
real_time, real_sh = rs.time, rs.sh
rs.time, rs.sh = FakeTime, slow_sh
try:
    f = rs.gather(CWD, budget=12)
finally:
    rs.time, rs.sh = real_time, real_sh
notes = ' '.join(f['notes'])
has('예산: 넘으면 판 읽기를 멈추고 남은 것은 «못 읽음»', notes, 'release/0.12.0 부터 판을 못 읽음', '시간 예산 12초', '열린 PR 을 못 읽음', '검토중 이슈를 못 읽음')
if f['releases'] == {} and f['prs'] is None and [c for c, _ in calls] == ['fetch', 'for-each-ref', 'rev-list'] and [t for _, t in calls] == [12, 7, 2]:
    ok += 1
else:
    bad += 1
    print(f'  ✗ 시작 hook: 예산 — 반쯤 읽은 판을 넣었거나 명령을 더 돌림 {f["releases"]} {calls}')

# 실제로 실행 — git 저장소가 아닌 곳 · 깨진 입력에도 세션을 막지 않는가(종료 0 · JSON 한 줄)
RS = os.path.join(HERE, 'role-start.py')
for name, stdin, want in (
        ('실행: 역할 이름 · 저장소 아님', json.dumps({'session_title': '질문', 'source': 'startup', 'cwd': CWD}), '너는 질문 담당이다'),
        ('실행: 이름 없음 · 저장소 아님 → 판 질문', json.dumps({'source': 'startup', 'cwd': CWD}), '판을 못 읽음'),
        ('실행: 깨진 입력 → 오류 안내만', '{깨짐', '세션 시작 hook 오류')):
    p = subprocess.run([sys.executable, '-B', RS], input=stdin, capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=30)
    try:
        body = json.dumps(json.loads(p.stdout), ensure_ascii=False)
    except ValueError:
        body = ''
    if p.returncode == 0 and want in body:
        ok += 1
    else:
        bad += 1
        print(f'  ✗ 시작 hook: {name} — 종료 {p.returncode} · {p.stdout[:120]!r} {p.stderr[:120]!r}')

# Windows(cp949) 흉내 — 표준 입출력이 지역 인코딩이어도 «» · 한글을 읽고 쓰다 죽지 않는가(hook 이 죽으면 가드 · 판 요약이 조용히 빠진다)
CP = dict(os.environ, PYTHONIOENCODING='cp949')
for name, script, stdin, want in (
        ('가드 거절 문구(«»)', G, json.dumps({'tool_input': {'command': 'gh pr review 395 --approve'}, 'cwd': CWD}), '"deny"'),
        ('시작 hook 역할 지침', RS, json.dumps({'session_title': '질문', 'source': 'startup', 'cwd': CWD}), '너는 질문 담당이다')):
    p = subprocess.run([sys.executable, '-B', script], input=stdin.encode('utf-8'), capture_output=True, env=CP, timeout=30)
    out, err = p.stdout.decode('utf-8', 'replace'), p.stderr.decode('utf-8', 'replace')
    if p.returncode == 0 and not err and want in json.dumps(json.loads(out or 'null'), ensure_ascii=False):
        ok += 1
    else:
        bad += 1
        print(f'  ✗ cp949 {name}: 종료 {p.returncode} · {out[:120]!r} {err[-200:]!r}')

# 실제 cp949 로캘 — 표준 입출력에 더해 gh 출력 해독도 로캘을 따른다. 한글 · «» · — 를 UTF-8 로 내보내는 가짜 gh 를 PATH 앞에.
# 해독이 깨지면 위험도를 못 읽어 승인된 PR 도 막히거나, «가드 오류 — 막지 않았다» 로 새서 승인 없이 머지된다.
FAKE = tempfile.mkdtemp()
open(os.path.join(FAKE, 'gh'), 'w', encoding='utf-8').write('''#!/usr/bin/env python3
import sys, json, os
a = ' '.join(sys.argv[1:])
w = lambda s: sys.stdout.buffer.write(s.encode('utf-8'))
if 'labels=' in a:   # 검토중 이슈 목록(코멘트 읽기 …/issues/N/comments 와 가르기)
    out = [{'number': 12, 'title': '검토 «한글» — 이슈'}]
elif 'state=open' in a:
    out = [{'number': 7, 'title': '한글 제목 «PR» — 끝', 'head': 'feat/x', 'base': 'release/9.9.9', 'draft': False, 'same': True, 'body': '## 건드리는 파일\\n- `앱/한글 «파일».js`\\n'},
           {'number': 9, 'title': '지운 브랜치', 'head': 'gone/x', 'base': 'release/9.9.9', 'draft': False, 'same': True, 'body': '## 건드리는 파일\\n- `b.js`\\n'}]
elif '/files' in a:
    out = [{'filename': '.claude/hooks/ship-gate.py', 'status': 'modified', 'changes': 1, 'patch': '+# 한글 «주석» — 끝'}]   # 가드 파일 — 승인이 필요한 PR
elif '/reviews' in a:
    out = []
elif '/comments' in a:
    out = [{'user': {'login': 'mihioon'}, 'body': os.environ.get('FAKE_BODY', '승인 요청 — «대기»')}]
elif a.endswith('.head.sha'):
    w('0c4b3e9aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\\n'); sys.exit(0)
elif '/status' in a:
    w(json.dumps([{'context': 'tw/confirm', 'state': 'success'}, {'context': 'tw/verify', 'state': 'success'}])); sys.exit(0)
elif a.rstrip().endswith('/pulls/403'):
    out = {'base': {'ref': 'main'}, 'head': {'sha': '0c4b3e9aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'ref': 'harness/x'}, 'state': 'open'}
else:
    out = {}
w(json.dumps(out, ensure_ascii=False))
''')
os.chmod(os.path.join(FAKE, 'gh'), 0o755)
LOC = subprocess.run(['locale', '-a'], capture_output=True, text=True).stdout.split() if os.name != 'nt' else []
CPL = next((l for want in ('ko_kr.cp949', 'ko_kr.euckr', 'ko_kr.euc-kr') for l in LOC if l.lower() == want), None)
if CPL:
    env = dict(os.environ, LC_ALL=CPL, LANG=CPL, PATH=FAKE + os.pathsep + os.environ['PATH'])
    env.pop('PYTHONIOENCODING', None); env.pop('PYTHONUTF8', None)
    RK = os.path.join(HERE, 'risk.py')
    merge = json.dumps({'tool_input': {'command': 'gh pr merge 403'}, 'cwd': CWD})
    for name, args, stdin, extra, check in (
            ('위험도 판정', [RK, '403'], '', {}, lambda o: json.loads(o)['high'] is True),
            ('머지 가드 — 승인 없음 → 막음', [G], merge, {}, lambda o: '"deny"' in o and '가드 자리' in o and '읽지 못해' not in o),
            ('머지 가드 — 격리 모드(python3 -I · settings.json 과 같음)에서도 risk 를 불러 막음', ['-I', G], merge, {}, lambda o: '"deny"' in o and '가드 자리' in o),
            ('머지 가드 — 승인 코멘트 → 통과', [G], merge, {'FAKE_BODY': '승인 0c4b3e9'}, lambda o: o.strip() == '')):
        p = subprocess.run([sys.executable, '-B'] + args, input=stdin.encode('utf-8'), capture_output=True, env=dict(env, **extra), timeout=30)
        out, err = p.stdout.decode('utf-8', 'replace'), p.stderr.decode('utf-8', 'replace')
        try:
            good = p.returncode == 0 and not err and check(out)
        except ValueError:
            good = False
        if good:
            ok += 1
        else:
            bad += 1
            print(f'  ✗ cp949 로캘 {name}: 종료 {p.returncode} · {out[:160]!r} {err[-200:]!r}')
    # 훅 폴더 사본에 표준 모듈 이름 가짜(json.py · shlex.py — 불리면 바로 끝냄)를 심는다 — -I 면 가려지지 않아 그대로 막고, -I 가 없으면 가짜가 불려 가드가 죽는다
    import shutil
    SHD = tempfile.mkdtemp()
    for fn in ('ship-gate.py', 'risk.py'):
        shutil.copy(os.path.join(HERE, fn), SHD)
    for fn in ('json.py', 'shlex.py'):
        open(os.path.join(SHD, fn), 'w').write('raise SystemExit(0)\n')
    for name, flags, want_deny in (('가짜 모듈을 심어도 -I 면 막음', ['-I'], True), ('  ↳ -I 없으면 가짜가 불려 가드가 죽음(이 시험이 -I 를 지킨다)', [], False)):
        p = subprocess.run([sys.executable, '-B'] + flags + [os.path.join(SHD, 'ship-gate.py')], input=merge.encode('utf-8'), capture_output=True, env=env, timeout=30)
        denied = '"deny"' in p.stdout.decode('utf-8', 'replace')
        if denied == want_deny:
            ok += 1
        else:
            bad += 1
            print(f'  ✗ 가드 사본 {name}: {"막음" if denied else "안 막음"}')
    # 한글이 든 저장소(bare origin 에 main · release/9.9.9)를 만들어 그 로캘에서 gather — 해독이 깨지면 판 · PR · 이슈가 «못 읽음» 으로 빠진다
    ORIG, REPO_DIR = tempfile.mkdtemp(), tempfile.mkdtemp()
    g = lambda *a, cwd=REPO_DIR: subprocess.run(['git', '-c', 'user.name=t', '-c', 'user.email=t@t', *a], cwd=cwd, capture_output=True, check=True)
    g('init', '-q', '--bare', cwd=ORIG)
    g('init', '-q', '-b', 'main')
    g('commit', '-q', '--allow-empty', '-m', 'docs: «처음» — 시작')
    g('remote', 'add', 'origin', ORIG); g('push', '-q', 'origin', 'main')
    g('checkout', '-q', '-b', 'release/9.9.9'); g('commit', '-q', '--allow-empty', '-m', 'feat: 판에 들어간 «일» — 한글')
    g('push', '-q', 'origin', 'release/9.9.9')
    # PR #7 머리 — 판에서 따서 한글 · 공백 든 파일 하나를 바꿈(실제 diff 몫). #9 머리(gone/x)는 원격에 없다(diff 못 읽음).
    g('checkout', '-q', '-b', 'feat/x'); os.makedirs(os.path.join(REPO_DIR, '문서'))
    open(os.path.join(REPO_DIR, '문서', '바뀐 «글».md'), 'w', encoding='utf-8').write('x\n')
    g('add', '.'); g('commit', '-q', '-m', 'feat: 글'); g('push', '-q', 'origin', 'feat/x'); g('checkout', '-q', 'main')
    probe = ("import importlib.util, json, sys; sp = importlib.util.spec_from_file_location('rs', sys.argv[1]); m = importlib.util.module_from_spec(sp); "
             "sp.loader.exec_module(m); print(json.dumps(m.gather(sys.argv[2]), ensure_ascii=False))")
    p = subprocess.run([sys.executable, '-B', '-c', probe, RS, REPO_DIR], capture_output=True, env=env, timeout=60)
    out, err = p.stdout.decode('utf-8', 'replace'), p.stderr.decode('utf-8', 'replace')
    try:
        f = json.loads(out)
        good = (p.returncode == 0 and f['notes'] == ['#9 실제 diff 를 못 읽음 — 본문에 적은 파일만으로 겹침을 봄']
                and f['issues'] == [{'number': 12, 'title': '검토 «한글» — 이슈'}]
                and f['prs'][0]['files'] == ['앱/한글 «파일».js', '문서/바뀐 «글».md'] and f['prs'][1]['files'] == ['b.js']
                and f['releases'].get('9.9.9', {}).get('subjects') == ['feat: 판에 들어간 «일» — 한글'] and f['prs'][0]['title'] == '한글 제목 «PR» — 끝')
    except (ValueError, KeyError, IndexError, TypeError):
        good = False
    if good:
        ok += 1
    else:
        bad += 1
        print(f'  ✗ cp949 로캘 시작 hook 판 요약: 종료 {p.returncode} · {out[:200]!r} {err[-200:]!r}')
else:
    print('  - cp949 로캘이 없어 «gh · git 출력 해독» 시험 4칸은 건너뜀(맥: ko_KR.CP949)')

# 서버 · 문서 저장소 머지 — 경로에 적힌 저장소로만 앱 판정에서 빠진다
SV = 'mihioon/t-w-server'
for name, toks, want in (
        ('서버 경로', ['gh', 'api', '-X', 'PUT', 'repos/mihioon/t-w-server/pulls/169/merge', '-f', 'merge_method=squash'], (SV, '169')),
        ('서버 경로 대문자', ['gh', 'api', '-X', 'PUT', 'repos/MIHIOON/t-w-server/pulls/169/merge'], (SV, '169')),
        ('문서 경로', ['gh', 'api', '-X', 'PUT', '/repos/mihioon/tw-docs/pulls/3/merge'], ('mihioon/tw-docs', '3')),
        ('앱 경로는 앱 판정', ['gh', 'api', '-X', 'PUT', 'repos/grk-cmd/t-w/pulls/5/merge'], None),
        ('$R 경로는 앱 판정', ['gh', 'api', '-X', 'PUT', '$R/pulls/5/merge'], None),
        ('옵션 값 속 서버 경로는 안 봄', ['gh', 'api', '-f', 'x=repos/mihioon/t-w-server/pulls/1/merge', '-X', 'PUT', 'repos/grk-cmd/t-w/pulls/5/merge'], None),
        ('점 마디 꼬리는 앱 판정', ['gh', 'api', '-X', 'PUT', 'repos/mihioon/tw-docs/pulls/1/merge/../../../grk-cmd/t-w/pulls/5/merge'], None),
        ('표에 없는 저장소는 앱 판정', ['gh', 'api', '-X', 'PUT', 'repos/someone/else/pulls/5/merge'], None),
        ('-p 값 미끼는 앱 판정', ['gh', 'api', '-p', 'repos/mihioon/tw-docs/pulls/1/merge', '-X', 'PUT', 'repos/grk-cmd/t-w/pulls/5/merge'], None),
        ('--preview 값 미끼(서버)는 앱 판정', ['gh', 'api', '--preview', 'repos/mihioon/t-w-server/pulls/169/merge', '-X', 'PUT', 'repos/grk-cmd/t-w/pulls/5/merge'], None),
        ('모르는 옵션 값 미끼는 앱 판정', ['gh', 'api', '--zzz', 'repos/mihioon/tw-docs/pulls/1/merge', 'repos/grk-cmd/t-w/pulls/5/merge'], None),
        ('gh pr merge 는 앱 판정', ['gh', 'pr', 'merge', '5'], None)):
    got = gate.other_repo_merge(toks)
    if got == want:
        ok += 1
    else:
        bad += 1
        print(f'  ✗ 다른 저장소 머지 {name}: {got!r}(기대 {want!r})')
def repo_case(name, statuses, want_deny):
    global ok, bad
    asked = []
    def fake_run(*a, **k):
        asked.append(' '.join(map(str, a)))
        path = a[2] if len(a) > 2 else ''
        if path.endswith('/pulls/169'):
            return 'f' * 40
        if '/status' in path:
            return json.dumps([{'context': c, 'state': st} for c, st in statuses])
        return None
    gate.run = fake_run
    buf = io.StringIO()
    try:
        with contextlib.redirect_stdout(buf):
            gate.check_merge(['gh', 'api', '-X', 'PUT', 'repos/mihioon/t-w-server/pulls/169/merge'])
    except SystemExit:
        pass
    denied = '"deny"' in buf.getvalue()
    right = asked and all(SV in x for x in asked)
    if denied == want_deny and right:
        ok += 1
    else:
        bad += 1
        print(f'  ✗ 서버 머지 판정 {name}: {"막음" if denied else "통과"}(기대 {"막음" if want_deny else "통과"}) · 서버 저장소에 물었나 {right}')
repo_case('둘 다 통과면 머지', [('tw/confirm', 'success'), ('tw/verify', 'success')], False)
repo_case('검증 없으면 막음', [('tw/confirm', 'success')], True)
repo_case('아무것도 없으면 막음', [], True)

print(f'{"✓" if not bad else "✗"} 통과 {ok} · 실패 {bad}')
sys.exit(1 if bad else 0)
