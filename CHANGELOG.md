# Changelog

## [0.5.0](https://github.com/campus-hand/campus-hand-frontend/compare/v0.4.0...v0.5.0) (2026-12-26)


### Features

* **app:** add Pro plans and the payment screens ([#18](https://github.com/campus-hand/campus-hand-frontend/issues/18)) ([d4b259b](https://github.com/campus-hand/campus-hand-frontend/commit/d4b259b406e7afa72d2c7a95e9f058aa3ead8b5c))
* **auth:** ask people signed in by SMS to confirm their email, and let them fix a typo ([#22](https://github.com/campus-hand/campus-hand-frontend/issues/22)) ([b689f17](https://github.com/campus-hand/campus-hand-frontend/commit/b689f17718e25321fd3708ee8730b38849c3bfd0))
* **auth:** switch the sign-in screens to the API ([#21](https://github.com/campus-hand/campus-hand-frontend/issues/21)) ([00570b2](https://github.com/campus-hand/campus-hand-frontend/commit/00570b24a3120109cb99f49813324e237ae1eed9))
* **blog:** read the campus blog from the API and let readers report a post ([#39](https://github.com/campus-hand/campus-hand-frontend/issues/39)) ([5a3a544](https://github.com/campus-hand/campus-hand-frontend/commit/5a3a54483957e0ee0aa962354374964a5c71099c))
* **blog:** write campus posts and follow them on My posts ([#42](https://github.com/campus-hand/campus-hand-frontend/issues/42)) ([06107b9](https://github.com/campus-hand/campus-hand-frontend/commit/06107b91191824fd632fb3d66553fa6dce100ee4))
* **home:** show the student's real Magezi credits on Home ([#36](https://github.com/campus-hand/campus-hand-frontend/issues/36)) ([ef956ba](https://github.com/campus-hand/campus-hand-frontend/commit/ef956baf5a2e0a5c86c934d4eb532a24ae002d85))
* **invite:** invite friends screen and the invited friend's welcome page ([#35](https://github.com/campus-hand/campus-hand-frontend/issues/35)) ([1232c72](https://github.com/campus-hand/campus-hand-frontend/commit/1232c72381adb3fa8a25be629b8222c5bedd63c2))
* **magezi:** ask Magezi on the API, with the 18+ step and the training switch ([#34](https://github.com/campus-hand/campus-hand-frontend/issues/34)) ([39904fa](https://github.com/campus-hand/campus-hand-frontend/commit/39904fab67a21393369a9e9435d2f8ec776a3009))
* **place:** pick your university, programme, year and semester after confirming ([#43](https://github.com/campus-hand/campus-hand-frontend/issues/43)) ([363ecae](https://github.com/campus-hand/campus-hand-frontend/commit/363ecae0a3db22537679f6a8fbccf128042f3fc8))
* **pro:** pay on Pesapal's page and confirm the payment through the API ([#23](https://github.com/campus-hand/campus-hand-frontend/issues/23)) ([af555ef](https://github.com/campus-hand/campus-hand-frontend/commit/af555ef04142b68b090d27574d9346399f39c459))
* **pro:** turn off card auto-renew in Settings ([#24](https://github.com/campus-hand/campus-hand-frontend/issues/24)) ([818747e](https://github.com/campus-hand/campus-hand-frontend/commit/818747e55747079e8fad41f36feed13fcc56c4f2))
* **reader:** open past papers as page images and rate them from the course unit page ([#37](https://github.com/campus-hand/campus-hand-frontend/issues/37)) ([17a6f32](https://github.com/campus-hand/campus-hand-frontend/commit/17a6f3283bd39a93fd8e57405b34046635c87eb2))
* **rewards:** show points, the weekly limit, history and badges on a Rewards screen ([#29](https://github.com/campus-hand/campus-hand-frontend/issues/29)) ([c8e74dc](https://github.com/campus-hand/campus-hand-frontend/commit/c8e74dcea74a2b14ea66a38f52cc83818b3bb256))
* **rewards:** spend points on days of Pro from the Rewards screen ([#31](https://github.com/campus-hand/campus-hand-frontend/issues/31)) ([59cb60a](https://github.com/campus-hand/campus-hand-frontend/commit/59cb60ae5542f55e0f8618fcb769650180a73b37))
* **security:** security headers on every page, strict CSP on sign-in and payment ([#40](https://github.com/campus-hand/campus-hand-frontend/issues/40)) ([a81dadf](https://github.com/campus-hand/campus-hand-frontend/commit/a81dadf0b4c71d583612188cee6d896d89492fea))
* **upload:** let uploaders appeal a rejection or removal from Your uploads ([#32](https://github.com/campus-hand/campus-hand-frontend/issues/32)) ([6770283](https://github.com/campus-hand/campus-hand-frontend/commit/677028379d85bef131f0a130d4981d32f85b48f8))
* **upload:** send uploads through the API and let visitors claim them after sign-up ([#26](https://github.com/campus-hand/campus-hand-frontend/issues/26)) ([a8ef76a](https://github.com/campus-hand/campus-hand-frontend/commit/a8ef76aa4d1b868876c50c709e90a60dc0d224f0))


### Bug Fixes

* **app:** use the approved copy and the 5-hour credit refill ([#27](https://github.com/campus-hand/campus-hand-frontend/issues/27)) ([459b460](https://github.com/campus-hand/campus-hand-frontend/commit/459b4606ba89544c42cbfa14954f8b2c01059bcc))
* **deps:** move parse5 to 8.1.1 and postcss-selector-parser to 7.1.8 ([#41](https://github.com/campus-hand/campus-hand-frontend/issues/41)) ([da02e8c](https://github.com/campus-hand/campus-hand-frontend/commit/da02e8c76415b92dcffe1c466ea6de1a14b76927))
* **deps:** move vite to 8.3.7 for GHSA-p4f5-76q4-ffq7 ([#33](https://github.com/campus-hand/campus-hand-frontend/issues/33)) ([69caff6](https://github.com/campus-hand/campus-hand-frontend/commit/69caff67aa952f1ebab9d754c4ce970f20f1d805))
* **landing:** show "Choose your university" until the first one is announced ([#28](https://github.com/campus-hand/campus-hand-frontend/issues/28)) ([9ad7245](https://github.com/campus-hand/campus-hand-frontend/commit/9ad72456bbb251de4d9ea2c1737bfe6e146a3bf9))
* **pro:** pay once by card when a card already renews Pro ([#30](https://github.com/campus-hand/campus-hand-frontend/issues/30)) ([d51fc68](https://github.com/campus-hand/campus-hand-frontend/commit/d51fc68a6c2b1d796d22195bb169def208b141f2))


### Performance Improvements

* **app:** keep the sign-in code off app pages ([#25](https://github.com/campus-hand/campus-hand-frontend/issues/25)) ([5330fda](https://github.com/campus-hand/campus-hand-frontend/commit/5330fda74d0148d4eba23893c7c0de079bfddb57))

## [0.4.0](https://github.com/campus-hand/campus-hand-frontend/compare/v0.3.0...v0.4.0) (2026-11-12)


### Features

* **app:** add the campus blog with topics and post pages ([#17](https://github.com/campus-hand/campus-hand-frontend/issues/17)) ([788f283](https://github.com/campus-hand/campus-hand-frontend/commit/788f28370ce345f1333a20ad49aecd2868c37346))
* **app:** add upload for students and guests, with reading-list books ([#15](https://github.com/campus-hand/campus-hand-frontend/issues/15)) ([2046a76](https://github.com/campus-hand/campus-hand-frontend/commit/2046a76f19bf35e59c4d073ba156f100e1f7f2f3))

## [0.3.0](https://github.com/campus-hand/campus-hand-frontend/compare/v0.2.0...v0.3.0) (2026-11-11)


### Features

* **app:** add the reader with Magezi, Quiz me, Ask and Add to shelf ([#12](https://github.com/campus-hand/campus-hand-frontend/issues/12)) ([5cdd0d7](https://github.com/campus-hand/campus-hand-frontend/commit/5cdd0d757c68a24d645c6c14229121daa9a3b96a))
* **app:** add tutors and session requests ([#14](https://github.com/campus-hand/campus-hand-frontend/issues/14)) ([0acbfaf](https://github.com/campus-hand/campus-hand-frontend/commit/0acbfafd08473f5f8aa5458cb8c1c35f80bbe01f))

## [0.2.0](https://github.com/campus-hand/campus-hand-frontend/compare/v0.1.1...v0.2.0) (2026-11-11)


### Features

* **app:** add the student app shell, Home dashboard and course unit pages ([#11](https://github.com/campus-hand/campus-hand-frontend/issues/11)) ([a7c161f](https://github.com/campus-hand/campus-hand-frontend/commit/a7c161fece0f2357e2b2c13eef19c11017f9dd38))
* **auth:** add sign-up, email confirmation, log-in, password reset and one-device screens ([#8](https://github.com/campus-hand/campus-hand-frontend/issues/8)) ([9d1a4d2](https://github.com/campus-hand/campus-hand-frontend/commit/9d1a4d23984ae628b3a6847d19608bab63e9afa0))
* **landing:** build landing page with day and night themes ([#4](https://github.com/campus-hand/campus-hand-frontend/issues/4)) ([7f09943](https://github.com/campus-hand/campus-hand-frontend/commit/7f09943c27944756d9330c7d264e0d15e815fbd0))
* **landing:** sticky header, phone menu, hover effects and themed scrollbar ([#6](https://github.com/campus-hand/campus-hand-frontend/issues/6)) ([713c22a](https://github.com/campus-hand/campus-hand-frontend/commit/713c22a9b8c26567455bc9cd3ae6757be5c4f3c1))


### Bug Fixes

* **landing:** remove repeated sections and show WhatsApp's mark on the share button ([#9](https://github.com/campus-hand/campus-hand-frontend/issues/9)) ([3d64a47](https://github.com/campus-hand/campus-hand-frontend/commit/3d64a47dc3ddbaa60447c1c42b9fa01f47e4a3ac))
* tidy the footer, phone menu close button and country-specific copy ([#10](https://github.com/campus-hand/campus-hand-frontend/issues/10)) ([4a89ff4](https://github.com/campus-hand/campus-hand-frontend/commit/4a89ff4aef293131c23c6eba078c6c68df00ae59))

## [0.1.1](https://github.com/campus-hand/campus-hand-frontend/compare/v0.1.0...v0.1.1) (2026-11-07)


### Bug Fixes

* **ci:** generate route types before typecheck and resolve dependency vulnerabilities ([56f29f1](https://github.com/campus-hand/campus-hand-frontend/commit/56f29f18ea77854f076a271d31a3b87d38cc3e96))
* **ci:** generate route types before typecheck and resolve dependency… ([2f06d69](https://github.com/campus-hand/campus-hand-frontend/commit/2f06d6914e5dcb03a77fd2d1e8d67c7a223dc4d8))
