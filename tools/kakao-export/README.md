# kakao-export — 카카오톡 PC 대화 자동 내보내기 (Windows)

허용 목록에 있는 대화방만 PC 카카오톡에서 열어 "대화 내보내기"로 `.txt`를 저장한다.
저장한 TXT는 SyncDay 화면의 **TXT 파일 읽기**로 넣는다. 배포하지 않는 로컬 도구다.

## 준비
1. Windows PC 카카오톡 로그인, **잠금모드 끄기** (설정 → 보안)
2. 화면 잠금, 절전 끄기 (UI 자동화는 잠긴 화면에서 동작하지 않는다)
3. `pip install -r tools/kakao-export/requirements.txt`
4. `config.example.json`을 `config.json`으로 복사하고 `rooms`에 채팅 목록에 보이는 방 이름을 **정확히** 적는다
   (`config.json`, `out/`은 커밋되지 않는다)

## 실행
```bat
python tools\kakao-export\export.py --dry-run   :: 방을 열고 제목만 확인, 저장 안 함
python tools\kakao-export\export.py             :: 실제 내보내기 → tools\kakao-export\out\
```
실행 중에는 마우스와 키보드를 건드리지 않는다.

| 종료 코드 | 의미 |
|---|---|
| 0 | 전부 성공 |
| 1 | 일부 방 실패 (나머지는 계속 처리) |
| 2 | 카카오톡 미실행 또는 미로그인 |
| 3 | 잠금모드 켜짐 (아무것도 클릭하지 않음) |
| 4 | 설정 오류 |

## 주기 실행 (3시간마다, 로그온 상태에서만)
```bat
schtasks /Create /TN "KakaoExport" /TR "<repo>\tools\kakao-export\run_export.bat" /SC HOURLY /MO 3 /IT
schtasks /Run /TN "KakaoExport"
schtasks /Delete /TN "KakaoExport"
```

## 안전장치
- 방 이름은 메인 창 검색칸에만 입력한다. 채팅 입력칸에는 아무것도 입력하지 않는다.
- 열린 창 제목이 방 이름과 정확히 같을 때만 내보낸다. 다르면 건너뛴다.
- 로그에는 방 이름 대신 순번만 남긴다.

## 확인 상태
- 단위 테스트(설정, 파일명, 제목 일치, 파일 완료 대기): `python -m unittest discover -s tools/kakao-export`
- 메인 창 구조(`EVA_Window_Dblclk` / `ChatRoomListView_*` / `LockModeView_*`)는 카카오톡 26.9.2에서 확인했다.
- **미확인**: 대화방에서 `Ctrl+S`가 내보내기 저장 창을 여는지, 저장 창 컨트롤 이름. 실제 방으로 `--dry-run` 후 1회 실행해 확인한다.
- 카카오 운영정책상 자동화 프로그램 사용에는 위험이 있다. 본인 계정에서 낮은 빈도로만 쓴다.
