// 조각 종류(0~17)마다의 색. 색상환을 18등분한다. 거울상 짝(F와 F' 등)은 번호가 이웃이라 색도 비슷하다.
export function pieceColor(type: number): string {
  return `hsl(${Math.round((type * 360) / 18)} 62% 64%)`;
}
