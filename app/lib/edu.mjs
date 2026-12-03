// 에듀 첫 강의: 서버를 처음 켤 때 한 번만 운영 책임자 이름으로 넣어요 (지우면 다시 넣지 않아요)
// 블록: text(글 · `코드` · ==형광펜==) · code(파일 이름 + 코드) · key(핵심) · quiz(확인 문제 · 정답 번호는 0부터)
export const STARTER = {
  title: '처음 하는 파이썬',
  subject: '코딩',
  level: '처음 해 보는 사람',
  intro: '설치부터 숫자 맞히기 게임까지, 한 강에 10분이면 돼요.',
  lessons: [
    {
      title: '설치하고 첫 줄',
      blocks: [
        { t: 'text', text: '파이썬은 사람 말에 가까운 프로그래밍 언어예요. 설치가 어렵다면 브라우저에서 바로 쓰는 온라인 편집기로 시작해도 돼요.\n\n첫 줄은 늘 화면에 글자를 띄우는 거예요.' },
        { t: 'code', name: 'hello.py', code: 'print("안녕, 모여봄!")' },
        { t: 'text', text: '`print()` 괄호 안에 넣은 걸 화면에 보여 줘요. 글자는 ==따옴표로 감싸요==.' },
        { t: 'key', text: '글자는 따옴표 안에 · print() 는 화면에 보여 주기' },
        { t: 'quiz', q: 'print("3 + 4") 는 무엇을 보여 줄까요?', options: ['7', '3 + 4', '오류'], answer: 1, why: '따옴표 안은 글자라서 계산하지 않고 그대로 보여 줘요' },
      ],
    },
    {
      title: '변수와 숫자',
      blocks: [
        { t: 'text', text: '변수는 이름표가 붙은 상자예요. 상자에 값을 넣어 두면 나중에 이름으로 꺼내 써요.' },
        { t: 'code', name: 'score.py', code: 'score = 80\nbonus = 5\nprint(score + bonus)' },
        { t: 'text', text: '`=` 는 \'같다\'가 아니라 ==오른쪽 값을 왼쪽 상자에 넣는다==는 뜻이에요.' },
        { t: 'key', text: '= 는 넣기 · 숫자는 + - * / 로 계산해요' },
        { t: 'quiz', q: 'a = 10 다음에 a = a + 2 를 하면 a 는?', options: ['10', '12', '2'], answer: 1, why: '오른쪽 a + 2 를 먼저 계산해서(12) 다시 a 에 넣어요' },
      ],
    },
    {
      title: '조건문',
      blocks: [
        { t: 'text', text: '조건에 따라 다른 일을 시킬 때 `if` 를 써요. 조건 끝에는 `:` 를 붙이고, 그 아래 줄은 ==4칸 들여 써요==.' },
        { t: 'code', name: 'grade.py', code: 'score = 85\nif score >= 90:\n    print("A")\nelif score >= 80:\n    print("B")\nelse:\n    print("다음엔 더 잘할 수 있어")' },
        { t: 'key', text: 'if → elif → else 순서로, 맞는 곳 하나만 돌아요 · 들여쓰기는 4칸' },
        { t: 'quiz', q: 'score = 90 이면 무엇이 나올까요?', options: ['A', 'B', '둘 다'], answer: 0, why: '90 >= 90 이 참이라 첫 칸에서 멈춰요' },
      ],
    },
    {
      title: '반복문',
      blocks: [
        { t: 'text', text: '같은 일을 여러 번 시킬 때 `for` 를 써요. 아래 코드는 1부터 10까지 차례로 보여 줘요.' },
        { t: 'code', name: 'loop.py', code: 'for i in range(1, 11):\n    print(i)' },
        { t: 'text', text: '==range(1, 11)== 은 1부터 10까지예요.' },
        { t: 'key', text: '끝 숫자는 빼고 세요 · range(1, 11) → 1 ~ 10' },
        { t: 'quiz', q: 'range(1, 6) 은 몇까지 셀까요?', options: ['6', '5', '4'], answer: 1, why: '끝 숫자 6 은 빼고 세서 1 ~ 5 예요' },
      ],
    },
    {
      title: '함수',
      blocks: [
        { t: 'text', text: '자주 쓰는 일은 함수로 묶고 이름을 붙여요. `def` 로 만들고, 이름 뒤에 괄호를 붙여 불러요.' },
        { t: 'code', name: 'cheer.py', code: 'def cheer(name):\n    return name + " 화이팅!"\n\nprint(cheer("수달"))' },
        { t: 'key', text: 'def 로 만들고 이름() 으로 불러요 · return 은 결과를 돌려줘요' },
        { t: 'quiz', q: 'cheer("판다") 는 무엇을 돌려줄까요?', options: ['판다', '판다 화이팅!', 'cheer'], answer: 1, why: 'name 에 "판다"가 들어가서 "판다" + " 화이팅!" 이 돼요' },
      ],
    },
    {
      title: '작은 게임 만들기',
      blocks: [
        { t: 'text', text: '지금까지 배운 걸 모아 숫자 맞히기 게임을 만들어요. `random` 은 파이썬에 들어 있는 도구 상자라 따로 깔지 않아도 돼요.' },
        { t: 'code', name: 'game.py', code: 'import random\n\nanswer = random.randint(1, 20)\nfor turn in range(5):\n    guess = int(input("1~20 숫자: "))\n    if guess == answer:\n        print("정답!")\n        break\n    elif guess < answer:\n        print("더 커요")\n    else:\n        print("더 작아요")\nelse:\n    print("아쉽다! 정답은", answer)' },
        { t: 'text', text: '`break` 는 반복을 바로 끝내요. `for` 뒤의 `else` 는 ==break 없이 끝까지 돌았을 때만== 돌아요.' },
        { t: 'key', text: '5번 안에 못 맞히면 for 의 else 가 정답을 알려 줘요' },
        { t: 'quiz', q: '기회를 10번으로 늘리려면?', options: ['range(5) 를 range(10) 으로', 'randint(1, 20) 을 randint(1, 10) 으로', 'break 를 지우기'], answer: 0, why: '반복하는 횟수는 range 안의 숫자가 정해요' },
      ],
    },
  ],
}
