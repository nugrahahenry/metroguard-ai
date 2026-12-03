# MetroGuard AI Phase 2.5 Design Decisions

## Asset-first Overview

Overview dimulai dari visual inspeksi APU dan keputusan AI pada cursor replay yang sama. Research metrics diposisikan setelah hero workspace agar angka agregat tidak bersaing dengan status aset saat ini.

## Progressive disclosure

Simple View dan Engineering View tetap memakai payload backend yang sama. Redesign hanya memperjelas hierarchy, grouping, dan context untuk mengurangi beban kognitif saat demo.

## Glanceable status

Status tetap memakai kombinasi icon, label, dan warna. Copy existing guardrails dipertahankan sehingga `No Active Alarm` tidak dibaca sebagai jaminan mesin sehat dan `Unknown` tidak dianggap nol.

## Shared replay shell

Replay controls diberi konteks eksplisit sebagai historical observation clock. Label `obs`, calendar span, model provenance, dan status synchronization tetap dipertahankan.

## Scope separation

Aggregate benchmark cards, current replay telemetry, dan provenance scope diberi grouping visual terpisah. Tidak ada angka benchmark baru atau telemetry sintetis yang ditambahkan.

## Responsive behavior

Desktop layout memakai sidebar tetap, sticky command shell, dan asymmetric hero grid. Di viewport lebih kecil, navigation menjadi horizontal scroll, hero menjadi satu kolom, dan tabel memperoleh horizontal scroll agar label tetap terbaca.

## Visual language

Porto Rail Intelligence V1.0 dipertahankan melalui Railway Navy, Metro Yellow, Telemetry Cyan, Metallic Silver, status colors, Barlow Condensed, Manrope, Inter, dan IBM Plex Mono. Card elevation dan accent rails digunakan untuk grouping tanpa mengubah semantics.
