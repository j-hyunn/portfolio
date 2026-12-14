export const profile = {
  name: '김제현',
  nameEn: 'Jehyun Kim',
  title: 'Product Manager',
  headline: ['문제를 ‘성과로’ 바꾸는', 'Product Manager 김제현입니다.'],
  intro: [
    '문제의 근본 원인을 찾고, 데이터로 우선순위를 정해 성과로 연결합니다.',
    '기획에서 멈추지 않고 AI 에이전트와 함께 설계부터 배포까지 직접 실행합니다.',
  ],
  birth: '1997.08.09',
  // 최근 학력이 위로 온다. [학교, 기간, 상태 (학점), 전공]
  education: [
    ['한국방송통신대학교', '2021.03 - 2023.02', '졸업 (3.6 / 4.5)', '미디어영상학'],
    ['용인대학교', '2016.03 - 2020.12', '중퇴 (3.2 / 4.5)', '문화관광학과'],
  ],
  location: 'Seoul, South Korea',
  phone: '010 5120 2220',
  email: 'lab.jehyun@gmail.com',
  avatarUrl: `${import.meta.env.BASE_URL}images/profile.png`,
  links: {
    github: 'https://github.com/j-hyunn',
    linkedin: 'https://www.linkedin.com/in/jehyunn',
    resume: '',
  },
}
