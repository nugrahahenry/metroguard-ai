# MetroGuard AI

Phase 1.1 research feasibility untuk MetroPT-3.

## Menjalankan audit

Gunakan interpreter project yang sudah dipakai untuk analisis UAS.

```powershell
C:\HenryDev\1HenryDev\KecerdasanBuatan\App\TIF16_PythonEnv\Scripts\python.exe src/algorithm_discovery.py
```

Script menghasilkan:

- Analisis operating state
- Ringkasan pressure recovery
- Korelasi sensor
- Baseline development Isolation Forest dan Local Outlier Factor
- Grafik replay di sekitar empat reported failure events

## Status riset

MetroPT-3 berstatus **Conditional GO**. Dataset mendukung eksplorasi state-conditioned pressure recovery, tetapi remainder data tidak berlabel lengkap dan hanya ada empat reported failure events. STRL masih berupa kandidat metode dan belum boleh disebut novelty atau metode final.

Sumber utama adalah [UCI MetroPT-3 Dataset](https://archive.ics.uci.edu/dataset/791/metropt+3+dataset).
