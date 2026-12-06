# PDS V2.8 領用交接

以 V2.7 獨立庫為基線（SHA256：efdd729c057ce180a7d89c35b63a3aaf3e0a2eefd8b89d6f6328329455d43803）。原始 Logo SHA256：57ecaecd02c205b813221b62d76ba3295bb2e535b40d200b08d2b5aa2af0bac2。獨立庫 V2.8 原地升級五個 UI，保留所有 SVG。MAIN 先以最新正式來源核對重疊功能，按需採用 `PDSCommunication`、`styles/pds-communication.css`、相關模板和型別；不要直接覆蓋既有共用播放器／訊息／通知實作。契約及測試見 `INTEGRATION.md`、`QA.json`。正式 API 版本與既有權限契約未驗證；需獨立實測安全麥克風、真實資料及實機效能。回復：不採用，或完整回退 V2.7，避免混搭 CSS 與 runtime。無正式網站部署或資料寫入。
