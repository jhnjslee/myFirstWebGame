export interface Stats {
  maxHealth: number;
  damage: number;
  armor: number;
  speed: number;
  range: number;
  cooldown: number;
  pickupRadius: number;
  experienceMultiplier: number;
}

export interface Sailor {
  id: 'captain' | 'wanderer' | 'diva' | 'giant';
  name: string;
  title: string;
  role: string;
  color: string;
  weapon: string;
  attackDescription: string;
  passive: string;
  passiveDescription: string;
  stats: Stats;
}

export const sailors: Sailor[] = [
  {
    id: 'captain', name: '이정훈', title: '불굴의 선장', role: '근접 성장형', color: '#ee7a79',
    weapon: '붉은장미 커틀러스', attackDescription: '조준한 방향으로 부채꼴 검격을 펼칩니다.',
    passive: '불굴의 의지', passiveDescription: '적 5마리 처치마다 공격력 +1. 최대 +12.',
    stats: { maxHealth: 110, damage: 28, armor: 1, speed: 205, range: 108, cooldown: 0.78, pickupRadius: 51, experienceMultiplier: 1 },
  },
  {
    id: 'wanderer', name: '임병건', title: '바다의 방랑자', role: '원거리 수집형', color: '#6dd4a7',
    weapon: '조련사의 새총', attackDescription: '조준한 방향으로 빠른 투사체를 발사합니다.',
    passive: '자연과의 교감', passiveDescription: '기본 수집 반경 96. 멀리서 경험치 보석과 코인을 끌어옵니다.',
    stats: { maxHealth: 100, damage: 22, armor: 0, speed: 218, range: 292, cooldown: 0.61, pickupRadius: 96, experienceMultiplier: 1 },
  },
  {
    id: 'diva', name: '유찬미', title: '폭풍의 지휘자', role: '광역 기동형', color: '#d4a9f4',
    weapon: '공명의 레이피어', attackDescription: '조준한 쪽 앞에 원형 공명파를 퍼뜨립니다.',
    passive: '완벽한 자원 관리', passiveDescription: '보석으로 얻는 경험치 +20%.',
    stats: { maxHealth: 82, damage: 20, armor: 0, speed: 246, range: 129, cooldown: 0.87, pickupRadius: 57, experienceMultiplier: 1.2 },
  },
  {
    id: 'giant', name: '한경훈', title: '침묵의 거인', role: '중량 타격형', color: '#8cb5fa',
    weapon: '거인의 닻', attackDescription: '조준한 쪽에 닻을 내려찍어 충격 범위의 적을 밀쳐냅니다.',
    passive: '타고난 재능', passiveDescription: '레벨 5에 도달하기 전까지 보석 경험치 +40%.',
    stats: { maxHealth: 146, damage: 43, armor: 3, speed: 162, range: 111, cooldown: 1.24, pickupRadius: 54, experienceMultiplier: 1 },
  },
];
