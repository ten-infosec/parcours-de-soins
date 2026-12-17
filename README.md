# Parcours de soins

한국에 사는 외국인을 위한 건강 상담·병원 추천 데모 (한국어 / English / Français).

- 증상 문장 → 문진 → 1·2·3차 병원 단계와 진료과 Top-3 안내
- 서울 전체 병원·의원 10,964곳, 치과 4,948곳, 한의원·한방병원 3,813곳, 약국 5,913곳 (건강보험심사평가원 전국 병의원 및 약국 현황, 2026.9.) — 구 단위로 나눠 필요한 곳만 불러옴
- 지하철역 좌표: 서울특별시 지하철역 좌표정보 (공공데이터포털, 2026.10.)
- 내 위치 또는 지하철역 기준 거리, 네이버 지도 (NAVER Cloud Platform Maps, Web Dynamic Map)
- 접수처·의사·약사에게 보여 주는 한국어 카드
- 홈 화면에 추가 (PWA): manifest.json, sw.js — 한 번 연 화면과 구 데이터는 오프라인에서도 열림

대기 인원, 진료비, 접수 기능은 예시이며 실제 병원에 접수되지 않습니다. 의학적 진단이 아닙니다.

Icons: Microsoft Fluent Emoji (MIT License).

## Tests

```
python3 -m http.server 8765          # 저장소 루트에서
node tests/run-symptom-tests.js      # 증상 문장 30개 (KO/EN/FR 각 10개): 진료과 Top-1과 응급 신호 확인
node tests/run-pwa.js                # manifest·아이콘·서비스 워커 오프라인 새로고침·'홈 화면에 추가' 카드
node tests/run-e2e.js                # 온보딩 → 홈 → 병원 → 상담 → 응급 → 내 진료 → 더보기 (KO/EN/FR), 페이지 오류 시 실패
node tests/run-dent-kmed.js          # 치과·한의원: 홈 진료과 버튼, 목록, 상세, 검색, 치통 상담 (KO/EN/FR)
node tools/build-er-index.js         # 구별 데이터에서 응급실 목록(data/seoul/er.js)을 다시 만들기
python3 tools/add-dent-kmed.py <csv폴더>   # HIRA 원본 CSV(UTF-8)로 치과·한의원을 구별 데이터에 추가 (사용법은 파일 맨 위 설명)
```
