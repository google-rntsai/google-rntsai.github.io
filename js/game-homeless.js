// 流浪漢難度：黑髮最多，白髮持續漂移，增加尋找難度。
startHairGame({
  blackHairs: 156,
  prioritizeWhiteHairWhenOverlapped: true,
  whiteHairDodgeOnContact: true,
  whiteHairDrift: true,
  whiteHairOpacity: 0.88,
  characterName: "流浪漢角色",
  baseImage: "./img/流浪漢.png",
  wrongImage: "./img/流浪漢拔錯毛.PNG",
  correctImage: "./img/流浪漢拔對毛.png",
  wrongHairAudio: "./mp3/痛二.mp3",
});
