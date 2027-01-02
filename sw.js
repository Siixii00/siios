const CACHE_NAME = 'sxios-v455';

// 啟動所需的東西（Tailwind 建置好的 CSS、idb、圖示與字型、three.js、JSZip）都已自架，安裝時就一起快取，第一次安裝完就能離線；不再連任何外部程式庫網站。

// <<app-assets（由 scripts/update-sw-assets.mjs 產生，請勿手改）
const APP_ASSETS = [
  '/siios/js/activity-api-handler.js',
  '/siios/js/activity-interceptor.js',
  '/siios/js/api/activity-sync.js',
  '/siios/js/api.js',
  '/siios/js/app.js',
  '/siios/js/apps/activity/index.js',
  '/siios/js/apps/album/index.js',
  '/siios/js/apps/album/style.css',
  '/siios/js/apps/ao3/index.js',
  '/siios/js/apps/ao3/style.css',
  '/siios/js/apps/appearance/index.js',
  '/siios/js/apps/appearance/style.css',
  '/siios/js/apps/appearance/tile-maker.js',
  '/siios/js/apps/arcade/gacha-rates.js',
  '/siios/js/apps/arcade/gacha-wish.js',
  '/siios/js/apps/arcade/games/bulls-core.js',
  '/siios/js/apps/arcade/games/bulls.js',
  '/siios/js/apps/arcade/games/daily.js',
  '/siios/js/apps/arcade/games/g2048-core.js',
  '/siios/js/apps/arcade/games/g2048.js',
  '/siios/js/apps/arcade/games/gomoku-core.js',
  '/siios/js/apps/arcade/games/gomoku.js',
  '/siios/js/apps/arcade/games/levels.js',
  '/siios/js/apps/arcade/games/lights-core.js',
  '/siios/js/apps/arcade/games/lights.js',
  '/siios/js/apps/arcade/games/memory-core.js',
  '/siios/js/apps/arcade/games/memory.js',
  '/siios/js/apps/arcade/games/mines-core.js',
  '/siios/js/apps/arcade/games/mines.js',
  '/siios/js/apps/arcade/games/slide-core.js',
  '/siios/js/apps/arcade/games/slide.js',
  '/siios/js/apps/arcade/games/snake-core.js',
  '/siios/js/apps/arcade/games/snake.js',
  '/siios/js/apps/arcade/games/sudoku-core.js',
  '/siios/js/apps/arcade/games/sudoku.js',
  '/siios/js/apps/arcade/index.js',
  '/siios/js/apps/arcade/lobby.js',
  '/siios/js/apps/arcade/style.css',
  '/siios/js/apps/bilibili/index.js',
  '/siios/js/apps/bilibili/library.js',
  '/siios/js/apps/bilibili/style.css',
  '/siios/js/apps/bubbles/index.js',
  '/siios/js/apps/bubbles/style.css',
  '/siios/js/apps/chats/call-replay.js',
  '/siios/js/apps/chats/chat-ai-tools.js',
  '/siios/js/apps/chats/chat-extras.js',
  '/siios/js/apps/chats/chat-media.js',
  '/siios/js/apps/chats/chat-settings.js',
  '/siios/js/apps/chats/chat-synth.js',
  '/siios/js/apps/chats/chat.js',
  '/siios/js/apps/chats/chats-nav.js',
  '/siios/js/apps/chats/contacts.js',
  '/siios/js/apps/chats/index.js',
  '/siios/js/apps/chats/media-size.js',
  '/siios/js/apps/chats/phone-check.js',
  '/siios/js/apps/chats/rooms.js',
  '/siios/js/apps/chats/shop.js',
  '/siios/js/apps/chats/studio.js',
  '/siios/js/apps/chats/style.css',
  '/siios/js/apps/chats/voice-call.js',
  '/siios/js/apps/chats/world-ui.js',
  '/siios/js/apps/chrome/index.js',
  '/siios/js/apps/chrome/style.css',
  '/siios/js/apps/community/index.js',
  '/siios/js/apps/countdown/index.js',
  '/siios/js/apps/daily-recipe/index.js',
  '/siios/js/apps/daily-recipe/recipes.js',
  '/siios/js/apps/daily-recipe/style.css',
  '/siios/js/apps/dating/date-stage.js',
  '/siios/js/apps/dating/dating-data.js',
  '/siios/js/apps/dating/design-draw.js',
  '/siios/js/apps/dating/design-specs.js',
  '/siios/js/apps/dating/designer-ui.js',
  '/siios/js/apps/dating/index.js',
  '/siios/js/apps/dating/look-editor.js',
  '/siios/js/apps/dating/menus.js',
  '/siios/js/apps/dating/movies.js',
  '/siios/js/apps/dating/nail-anatomy.js',
  '/siios/js/apps/dating/nail-salon.js',
  '/siios/js/apps/dating/nail-svg.js',
  '/siios/js/apps/dating/nails.js',
  '/siios/js/apps/dating/pixel.js',
  '/siios/js/apps/dating/portrait.js',
  '/siios/js/apps/dating/scene-ui.js',
  '/siios/js/apps/dating/scene3d.js',
  '/siios/js/apps/dating/studio.js',
  '/siios/js/apps/dating/style.css',
  '/siios/js/apps/dating/three-head.js',
  '/siios/js/apps/dating/three-models.js',
  '/siios/js/apps/dating/three-outfit.js',
  '/siios/js/apps/dating/three-stage.js',
  '/siios/js/apps/dating/three-toon.js',
  '/siios/js/apps/dating/town.js',
  '/siios/js/apps/dating/wardrobe-items.js',
  '/siios/js/apps/dating/wardrobe.js',
  '/siios/js/apps/delivery/index.js',
  '/siios/js/apps/delivery/restaurants.js',
  '/siios/js/apps/delivery/services.js',
  '/siios/js/apps/delivery/style.css',
  '/siios/js/apps/drift-bottle/index.js',
  '/siios/js/apps/drift-bottle/style.css',
  '/siios/js/apps/drift-bottle/tarot.js',
  '/siios/js/apps/emoji-shop/index.js',
  '/siios/js/apps/emoji-shop/style.css',
  '/siios/js/apps/exchange-diary/index.js',
  '/siios/js/apps/exchange-diary/style.css',
  '/siios/js/apps/facebook/index.js',
  '/siios/js/apps/facebook/style.css',
  '/siios/js/apps/farm/game.js',
  '/siios/js/apps/farm/index.js',
  '/siios/js/apps/farm/scene.js',
  '/siios/js/apps/farm/sfx.js',
  '/siios/js/apps/farm/style.css',
  '/siios/js/apps/gift-shop/index.js',
  '/siios/js/apps/gift-shop/style.css',
  '/siios/js/apps/grove/index.js',
  '/siios/js/apps/guzi-guide/album-core.js',
  '/siios/js/apps/guzi-guide/canvas-disc.js',
  '/siios/js/apps/guzi-guide/canvas-render.js',
  '/siios/js/apps/guzi-guide/canvas-solid.js',
  '/siios/js/apps/guzi-guide/char-design.js',
  '/siios/js/apps/guzi-guide/char-shop.js',
  '/siios/js/apps/guzi-guide/cutout.js',
  '/siios/js/apps/guzi-guide/data.js',
  '/siios/js/apps/guzi-guide/design-run.js',
  '/siios/js/apps/guzi-guide/design.js',
  '/siios/js/apps/guzi-guide/diecut.js',
  '/siios/js/apps/guzi-guide/disc-core.js',
  '/siios/js/apps/guzi-guide/form3d.js',
  '/siios/js/apps/guzi-guide/hdr.js',
  '/siios/js/apps/guzi-guide/index.js',
  '/siios/js/apps/guzi-guide/inflate.js',
  '/siios/js/apps/guzi-guide/look3d.js',
  '/siios/js/apps/guzi-guide/outline.js',
  '/siios/js/apps/guzi-guide/shop-board.js',
  '/siios/js/apps/guzi-guide/shop-core.js',
  '/siios/js/apps/guzi-guide/shop-fans.js',
  '/siios/js/apps/guzi-guide/shop-keeper.js',
  '/siios/js/apps/guzi-guide/shop-orders.js',
  '/siios/js/apps/guzi-guide/shop-packs.js',
  '/siios/js/apps/guzi-guide/store.js',
  '/siios/js/apps/guzi-guide/studio-files.js',
  '/siios/js/apps/guzi-guide/style.css',
  '/siios/js/apps/guzi-guide/three-disc.js',
  '/siios/js/apps/guzi-guide/three-doll.js',
  '/siios/js/apps/guzi-guide/three-mount.js',
  '/siios/js/apps/guzi-guide/three-product.js',
  '/siios/js/apps/guzi-guide/three-solid.js',
  '/siios/js/apps/guzi-guide/ui-album.js',
  '/siios/js/apps/guzi-guide/ui-design.js',
  '/siios/js/apps/guzi-guide/ui-shop.js',
  '/siios/js/apps/guzi-guide/ui-studio.js',
  '/siios/js/apps/guzi-guide/visit.js',
  '/siios/js/apps/health/index.js',
  '/siios/js/apps/health/style.css',
  '/siios/js/apps/help/deploy-quiz.js',
  '/siios/js/apps/help/help-data-en.js',
  '/siios/js/apps/help/help-data-ja.js',
  '/siios/js/apps/help/help-data-ko.js',
  '/siios/js/apps/help/help-data-th.js',
  '/siios/js/apps/help/help-data-vi.js',
  '/siios/js/apps/help/help-data.js',
  '/siios/js/apps/help/help-lang.js',
  '/siios/js/apps/help/index.js',
  '/siios/js/apps/help/style.css',
  '/siios/js/apps/home/house.js',
  '/siios/js/apps/home/index.js',
  '/siios/js/apps/home/room.js',
  '/siios/js/apps/home/room3d.js',
  '/siios/js/apps/home/style.css',
  '/siios/js/apps/instagram/index.js',
  '/siios/js/apps/instagram/style.css',
  '/siios/js/apps/invest/index.js',
  '/siios/js/apps/invest/market.js',
  '/siios/js/apps/invest/style.css',
  '/siios/js/apps/invest/world-events.js',
  '/siios/js/apps/kakaopay/allowance-ui.js',
  '/siios/js/apps/kakaopay/fund-ui.js',
  '/siios/js/apps/kakaopay/index.js',
  '/siios/js/apps/kakaopay/savings-ui.js',
  '/siios/js/apps/kakaopay/style.css',
  '/siios/js/apps/legal/index.js',
  '/siios/js/apps/lofter/feed.js',
  '/siios/js/apps/lofter/index.js',
  '/siios/js/apps/lofter/story.js',
  '/siios/js/apps/lofter/style.css',
  '/siios/js/apps/match-3/engine.js',
  '/siios/js/apps/match-3/index.js',
  '/siios/js/apps/match-3/shelf.js',
  '/siios/js/apps/match-3/style.css',
  '/siios/js/apps/mcp-market/code-templates.js',
  '/siios/js/apps/mcp-market/deploy-helpers.js',
  '/siios/js/apps/mcp-market/deploy-wizard.js',
  '/siios/js/apps/mcp-market/index.js',
  '/siios/js/apps/mcp-market/style.css',
  '/siios/js/apps/mcp-market/test-worker-syntax.js',
  '/siios/js/apps/mcp-market/tool-helpers.js',
  '/siios/js/apps/mcp-market/tools-catalog.js',
  '/siios/js/apps/mcp-market/ziwei-engine-template.js',
  '/siios/js/apps/memory/index.js',
  '/siios/js/apps/memory/style.css',
  '/siios/js/apps/mini/cast.js',
  '/siios/js/apps/mini/shell.js',
  '/siios/js/apps/mini/style.css',
  '/siios/js/apps/murmur/index.js',
  '/siios/js/apps/music/albums.js',
  '/siios/js/apps/music/danmaku-core.js',
  '/siios/js/apps/music/index.js',
  '/siios/js/apps/music/playback.js',
  '/siios/js/apps/music/soundcloud.js',
  '/siios/js/apps/music/studio.js',
  '/siios/js/apps/music/style.css',
  '/siios/js/apps/omikuji/draw.js',
  '/siios/js/apps/omikuji/index.js',
  '/siios/js/apps/passkey/index.js',
  '/siios/js/apps/passkey/style.css',
  '/siios/js/apps/payment-code/index.js',
  '/siios/js/apps/payment-code/style.css',
  '/siios/js/apps/personal-wiki/article.js',
  '/siios/js/apps/personal-wiki/history-manager.js',
  '/siios/js/apps/personal-wiki/index.js',
  '/siios/js/apps/personal-wiki/link-system.js',
  '/siios/js/apps/personal-wiki/migration.js',
  '/siios/js/apps/personal-wiki/operation-queue.js',
  '/siios/js/apps/personal-wiki/style.css',
  '/siios/js/apps/personal-wiki/sync-engine.js',
  '/siios/js/apps/personal-wiki/templates.js',
  '/siios/js/apps/phone/index.js',
  '/siios/js/apps/phone/style.css',
  '/siios/js/apps/plush/index.js',
  '/siios/js/apps/pomodoro/index.js',
  '/siios/js/apps/pomodoro/scene.js',
  '/siios/js/apps/pomodoro/style.css',
  '/siios/js/apps/pub/index.js',
  '/siios/js/apps/pub/style.css',
  '/siios/js/apps/registry.js',
  '/siios/js/apps/settings/activity-privacy-settings.js',
  '/siios/js/apps/settings/api-config.js',
  '/siios/js/apps/settings/backup-settings.js',
  '/siios/js/apps/settings/char-from-text.js',
  '/siios/js/apps/settings/char-ping-settings.js',
  '/siios/js/apps/settings/char-settings.js',
  '/siios/js/apps/settings/char-work-settings.js',
  '/siios/js/apps/settings/chat-bridge.js',
  '/siios/js/apps/settings/cross-device-settings.js',
  '/siios/js/apps/settings/discord-guide-data.js',
  '/siios/js/apps/settings/discord-guide.js',
  '/siios/js/apps/settings/discord-settings.js',
  '/siios/js/apps/settings/discord-user-binding.js',
  '/siios/js/apps/settings/github-settings.js',
  '/siios/js/apps/settings/import-settings.js',
  '/siios/js/apps/settings/index.js',
  '/siios/js/apps/settings/mcp-guide-data.js',
  '/siios/js/apps/settings/mcp-guide.js',
  '/siios/js/apps/settings/mcp-settings.js',
  '/siios/js/apps/settings/memory-settings.js',
  '/siios/js/apps/settings/push-settings.js',
  '/siios/js/apps/settings/real-phone-settings.js',
  '/siios/js/apps/settings/research-settings.js',
  '/siios/js/apps/settings/style.css',
  '/siios/js/apps/settings/synth-settings.js',
  '/siios/js/apps/settings/user-mask-settings.js',
  '/siios/js/apps/settings/voice-call-settings.js',
  '/siios/js/apps/shelf/index.js',
  '/siios/js/apps/smart-painter/index.js',
  '/siios/js/apps/smart-painter/style.css',
  '/siios/js/apps/taobao/index.js',
  '/siios/js/apps/taobao/style.css',
  '/siios/js/apps/theater/index.js',
  '/siios/js/apps/theater/script.js',
  '/siios/js/apps/theater/style.css',
  '/siios/js/apps/theme-shop/index.js',
  '/siios/js/apps/theme-shop/style.css',
  '/siios/js/apps/timetree/index.js',
  '/siios/js/apps/timetree/style.css',
  '/siios/js/apps/touch/index.js',
  '/siios/js/apps/touch/style.css',
  '/siios/js/apps/twitch/filter.js',
  '/siios/js/apps/twitch/index.js',
  '/siios/js/apps/twitch/style.css',
  '/siios/js/apps/twitter/account.js',
  '/siios/js/apps/twitter/avatar.js',
  '/siios/js/apps/twitter/index.js',
  '/siios/js/apps/twitter/style.css',
  '/siios/js/apps/twitter/thread.js',
  '/siios/js/apps/weather/index.js',
  '/siios/js/apps/weather/style.css',
  '/siios/js/apps/weverse/index.js',
  '/siios/js/apps/weverse/style.css',
  '/siios/js/apps/widget/index.js',
  '/siios/js/apps/widget/style.css',
  '/siios/js/apps/work/board.js',
  '/siios/js/apps/work/index.js',
  '/siios/js/apps/work/style.css',
  '/siios/js/apps/world-info/ai-worldbook.js',
  '/siios/js/apps/world-info/book-pages.js',
  '/siios/js/apps/world-info/builtin-worldbooks.js',
  '/siios/js/apps/world-info/character-picker.js',
  '/siios/js/apps/world-info/entry-editor.js',
  '/siios/js/apps/world-info/global-forbidden-list.js',
  '/siios/js/apps/world-info/global-settings-list.js',
  '/siios/js/apps/world-info/import-key.js',
  '/siios/js/apps/world-info/import-worldbook.js',
  '/siios/js/apps/world-info/index.js',
  '/siios/js/apps/world-info/keyword-settings-list.js',
  '/siios/js/apps/world-info/style.css',
  '/siios/js/apps/world-info/theater-settings-list.js',
  '/siios/js/apps/youtube/index.js',
  '/siios/js/apps/youtube/style.css',
  '/siios/js/components.js',
  '/siios/js/constants/rp-system-prompt.js',
  '/siios/js/core/activity-context.js',
  '/siios/js/core/activity-format.js',
  '/siios/js/core/activity-memory.js',
  '/siios/js/core/activity-privacy-fix.js',
  '/siios/js/core/age-core.js',
  '/siios/js/core/age-gate.js',
  '/siios/js/core/age-restricted.js',
  '/siios/js/core/allowance-store.js',
  '/siios/js/core/allowance.js',
  '/siios/js/core/android-chrome.js',
  '/siios/js/core/api-response.js',
  '/siios/js/core/api-url.js',
  '/siios/js/core/app-context-builder.js',
  '/siios/js/core/app-icon-editor.js',
  '/siios/js/core/app-icons.js',
  '/siios/js/core/app-switcher.js',
  '/siios/js/core/app-version.js',
  '/siios/js/core/appearance-buttons.js',
  '/siios/js/core/appearance-colors.js',
  '/siios/js/core/appearance-css.js',
  '/siios/js/core/appearance-dom.js',
  '/siios/js/core/appearance-editor.js',
  '/siios/js/core/appearance-media.js',
  '/siios/js/core/appearance-palette.js',
  '/siios/js/core/appearance-rules.js',
  '/siios/js/core/appearance.js',
  '/siios/js/core/arcade-income.js',
  '/siios/js/core/assistive-touch.js',
  '/siios/js/core/backup-manager.js',
  '/siios/js/core/backup-secrets.js',
  '/siios/js/core/browser-content.js',
  '/siios/js/core/calendar.js',
  '/siios/js/core/call-audio.js',
  '/siios/js/core/card-source.js',
  '/siios/js/core/char-income-store.js',
  '/siios/js/core/char-income.js',
  '/siios/js/core/char-ping-live.js',
  '/siios/js/core/char-ping-store.js',
  '/siios/js/core/char-ping.js',
  '/siios/js/core/char-schedule-live.js',
  '/siios/js/core/char-schedule-store.js',
  '/siios/js/core/char-schedule.js',
  '/siios/js/core/char-wiki-live.js',
  '/siios/js/core/char-wiki-store.js',
  '/siios/js/core/char-wiki.js',
  '/siios/js/core/character-sheet.js',
  '/siios/js/core/chat-bridge.js',
  '/siios/js/core/chat-mcp-handler.js',
  '/siios/js/core/chat-rooms.js',
  '/siios/js/core/chat-skin-store.js',
  '/siios/js/core/chat-skin.js',
  '/siios/js/core/co-read.js',
  '/siios/js/core/co-watch-prompt.js',
  '/siios/js/core/co-watch.js',
  '/siios/js/core/community-config.js',
  '/siios/js/core/countdown.js',
  '/siios/js/core/crop-math.js',
  '/siios/js/core/cross-device/encryption.js',
  '/siios/js/core/cross-device/github-sync.js',
  '/siios/js/core/cross-device/sync-manager.js',
  '/siios/js/core/data-reset.js',
  '/siios/js/core/device.js',
  '/siios/js/core/dialogs.js',
  '/siios/js/core/diorama.js',
  '/siios/js/core/discord-diagnose.js',
  '/siios/js/core/discord-memory-sync.js',
  '/siios/js/core/discord-presence.js',
  '/siios/js/core/discord-worker-client.js',
  '/siios/js/core/dislikes.js',
  '/siios/js/core/edition.js',
  '/siios/js/core/embedding/index.js',
  '/siios/js/core/embedding/presets.js',
  '/siios/js/core/emoji-keep.js',
  '/siios/js/core/fanfic-npc-ui.js',
  '/siios/js/core/fanfic-pairing.js',
  '/siios/js/core/fanfic-share.js',
  '/siios/js/core/force-update.js',
  '/siios/js/core/fund-store.js',
  '/siios/js/core/fund.js',
  '/siios/js/core/game-fx.js',
  '/siios/js/core/game-sfx.js',
  '/siios/js/core/gif.js',
  '/siios/js/core/gift-ideas.js',
  '/siios/js/core/gift-log.js',
  '/siios/js/core/gifts.js',
  '/siios/js/core/grove.js',
  '/siios/js/core/home-layout.js',
  '/siios/js/core/i18n.js',
  '/siios/js/core/image-crop.js',
  '/siios/js/core/image-palette.js',
  '/siios/js/core/image-tools.js',
  '/siios/js/core/importers/ai-assist.js',
  '/siios/js/core/importers/apply.js',
  '/siios/js/core/importers/parse.js',
  '/siios/js/core/jobs.js',
  '/siios/js/core/json-extract.js',
  '/siios/js/core/legal-text-en.js',
  '/siios/js/core/legal-text.js',
  '/siios/js/core/library-client.js',
  '/siios/js/core/library-config.js',
  '/siios/js/core/local-tools.js',
  '/siios/js/core/mcp-client.js',
  '/siios/js/core/mcp-intelligence/index.js',
  '/siios/js/core/memory-prefs.js',
  '/siios/js/core/memory-saver.js',
  '/siios/js/core/memory-sources.js',
  '/siios/js/core/memory-system/decay-engine.js',
  '/siios/js/core/memory-system/digest.js',
  '/siios/js/core/memory-system/emotion-tagger.js',
  '/siios/js/core/memory-system/index.js',
  '/siios/js/core/memory-system/memory-classifier.js',
  '/siios/js/core/memory-system/sensory-extractor.js',
  '/siios/js/core/memory-system/sleep-engine.js',
  '/siios/js/core/memory-system/spatiotemporal-tagger.js',
  '/siios/js/core/model-identity.js',
  '/siios/js/core/motion.js',
  '/siios/js/core/music-compose.js',
  '/siios/js/core/music-library.js',
  '/siios/js/core/music-render.js',
  '/siios/js/core/music-suggest.js',
  '/siios/js/core/omikuji.js',
  '/siios/js/core/onboarding-core.js',
  '/siios/js/core/onboarding.js',
  '/siios/js/core/openai-compat-install.js',
  '/siios/js/core/openai-compat.js',
  '/siios/js/core/orders.js',
  '/siios/js/core/penalty.js',
  '/siios/js/core/period-calculator.js',
  '/siios/js/core/phone-check.js',
  '/siios/js/core/pixel-sprites.js',
  '/siios/js/core/props3d.js',
  '/siios/js/core/push-client.js',
  '/siios/js/core/push-plan.js',
  '/siios/js/core/real-phone.js',
  '/siios/js/core/real-shops.js',
  '/siios/js/core/real-world-context.js',
  '/siios/js/core/reasoning-filter.js',
  '/siios/js/core/recents.js',
  '/siios/js/core/research-config.js',
  '/siios/js/core/research-core.js',
  '/siios/js/core/research.js',
  '/siios/js/core/savings-store.js',
  '/siios/js/core/savings.js',
  '/siios/js/core/seeded.js',
  '/siios/js/core/share-link.js',
  '/siios/js/core/shelf.js',
  '/siios/js/core/shopping-store.js',
  '/siios/js/core/siiosbook-build.js',
  '/siios/js/core/siiosbook-install.js',
  '/siios/js/core/siiosbook.js',
  '/siios/js/core/sky-events.js',
  '/siios/js/core/social-ai.js',
  '/siios/js/core/synth-client.js',
  '/siios/js/core/thumbnail.js',
  '/siios/js/core/tile-layout.js',
  '/siios/js/core/user-font.js',
  '/siios/js/core/vision-describe.js',
  '/siios/js/core/voice-call.js',
  '/siios/js/core/voice-services.js',
  '/siios/js/core/wallet-limits.js',
  '/siios/js/core/wallet.js',
  '/siios/js/core/wallpapers.js',
  '/siios/js/core/widget-layout.js',
  '/siios/js/core/widgets.js',
  '/siios/js/core/world-info-loader.js',
  '/siios/js/core/world-vars.js',
  '/siios/js/core/worldbook-ai.js',
  '/siios/js/core/worldbook-installer.js',
  '/siios/js/core/worldbook-parser.js',
  '/siios/js/core/worldbook-store.js',
  '/siios/js/core/worldbooks.js',
  '/siios/js/core/zh-fold.js',
  '/siios/js/core/zip-store.js',
  '/siios/js/core/ziwei-lazy-loader.js',
  '/siios/js/core/ziwei-mcp-client.js',
  '/siios/js/core/ziwei-service.js',
  '/siios/js/db.js',
  '/siios/js/db_part1.js',
  '/siios/js/debug-logger.js',
  '/siios/js/homescreen.js',
  '/siios/js/i18n/en/chat-messages.js',
  '/siios/js/i18n/en/chat.js',
  '/siios/js/i18n/en/common.js',
  '/siios/js/i18n/en/index.js',
  '/siios/js/i18n/en/messages.js',
  '/siios/js/i18n/en/mini-apps.js',
  '/siios/js/i18n/en/more-apps-a-l.js',
  '/siios/js/i18n/en/more-apps-m-z.js',
  '/siios/js/i18n/en/more-core.js',
  '/siios/js/i18n/en/more-dating.js',
  '/siios/js/i18n/en/more-food.js',
  '/siios/js/i18n/en/more-manual.js',
  '/siios/js/i18n/en/onboarding-extra.js',
  '/siios/js/i18n/en/onboarding.js',
  '/siios/js/i18n/en/settings.js',
  '/siios/js/i18n/en/skin.js',
  '/siios/js/i18n/ja/chat-messages.js',
  '/siios/js/i18n/ja/chat.js',
  '/siios/js/i18n/ja/common.js',
  '/siios/js/i18n/ja/index.js',
  '/siios/js/i18n/ja/messages.js',
  '/siios/js/i18n/ja/mini-apps.js',
  '/siios/js/i18n/ja/onboarding-extra.js',
  '/siios/js/i18n/ja/onboarding.js',
  '/siios/js/i18n/ja/settings.js',
  '/siios/js/i18n/ja/skin.js',
  '/siios/js/i18n/ko/chat-messages.js',
  '/siios/js/i18n/ko/chat.js',
  '/siios/js/i18n/ko/common.js',
  '/siios/js/i18n/ko/index.js',
  '/siios/js/i18n/ko/messages.js',
  '/siios/js/i18n/ko/mini-apps.js',
  '/siios/js/i18n/ko/onboarding-extra.js',
  '/siios/js/i18n/ko/onboarding.js',
  '/siios/js/i18n/ko/settings.js',
  '/siios/js/i18n/ko/skin.js',
  '/siios/js/i18n/th/chat-messages.js',
  '/siios/js/i18n/th/chat.js',
  '/siios/js/i18n/th/common.js',
  '/siios/js/i18n/th/index.js',
  '/siios/js/i18n/th/messages.js',
  '/siios/js/i18n/th/mini-apps.js',
  '/siios/js/i18n/th/onboarding-extra.js',
  '/siios/js/i18n/th/onboarding.js',
  '/siios/js/i18n/th/settings.js',
  '/siios/js/i18n/th/skin.js',
  '/siios/js/i18n/vi/chat-messages.js',
  '/siios/js/i18n/vi/chat.js',
  '/siios/js/i18n/vi/common.js',
  '/siios/js/i18n/vi/index.js',
  '/siios/js/i18n/vi/messages.js',
  '/siios/js/i18n/vi/mini-apps.js',
  '/siios/js/i18n/vi/onboarding-extra.js',
  '/siios/js/i18n/vi/onboarding.js',
  '/siios/js/i18n/vi/settings.js',
  '/siios/js/i18n/vi/skin.js',
  '/siios/js/lockscreen.js',
  '/siios/js/router.js',
  '/siios/js/scroll-handler.js',
  '/siios/js/utils/html.js',
  '/siios/js/utils/image.js',
  '/siios/js/vendor/idb.js',
  '/siios/js/vendor/jszip.min.js',
  '/siios/js/vendor/opencc-t2cn.js',
  '/siios/js/vendor/qrcode-generator.js',
  '/siios/js/vendor/three.module.min.js',
  '/siios/css/android.css',
  '/siios/css/claude-tokens.css',
  '/siios/css/fonts.css',
  '/siios/css/game-ui.css',
  '/siios/css/ios.css',
  '/siios/css/kakao.css',
  '/siios/css/motion.css',
  '/siios/css/notion-tokens.css',
  '/siios/css/shared.css',
  '/siios/css/tailwind.css',
  '/siios/assets/vendor/fontawesome/css/all.min.css',
  '/siios/assets/vendor/fontawesome/webfonts/fa-brands-400.woff2',
  '/siios/assets/vendor/fontawesome/webfonts/fa-regular-400.woff2',
  '/siios/assets/vendor/fontawesome/webfonts/fa-solid-900.woff2',
  '/siios/assets/vendor/fontawesome/webfonts/fa-v4compatibility.woff2',
  '/siios/assets/vendor/fonts/be-vietnam-pro-latin-400.woff2',
  '/siios/assets/vendor/fonts/be-vietnam-pro-latin-500.woff2',
  '/siios/assets/vendor/fonts/be-vietnam-pro-latin-600.woff2',
  '/siios/assets/vendor/fonts/be-vietnam-pro-latin-700.woff2',
  '/siios/assets/vendor/fonts/be-vietnam-pro-latin-ext-400.woff2',
  '/siios/assets/vendor/fonts/be-vietnam-pro-latin-ext-500.woff2',
  '/siios/assets/vendor/fonts/be-vietnam-pro-latin-ext-600.woff2',
  '/siios/assets/vendor/fonts/be-vietnam-pro-latin-ext-700.woff2',
  '/siios/assets/vendor/fonts/be-vietnam-pro-vietnamese-400.woff2',
  '/siios/assets/vendor/fonts/be-vietnam-pro-vietnamese-500.woff2',
  '/siios/assets/vendor/fonts/be-vietnam-pro-vietnamese-600.woff2',
  '/siios/assets/vendor/fonts/be-vietnam-pro-vietnamese-700.woff2',
  '/siios/assets/vendor/fonts/inter-cyrillic-400.woff2',
  '/siios/assets/vendor/fonts/inter-cyrillic-ext-400.woff2',
  '/siios/assets/vendor/fonts/inter-greek-400.woff2',
  '/siios/assets/vendor/fonts/inter-greek-ext-400.woff2',
  '/siios/assets/vendor/fonts/inter-latin-400.woff2',
  '/siios/assets/vendor/fonts/inter-latin-ext-400.woff2',
  '/siios/assets/vendor/fonts/inter-vietnamese-400.woff2',
  '/siios/assets/vendor/fonts/jetbrains-mono-cyrillic-400.woff2',
  '/siios/assets/vendor/fonts/jetbrains-mono-cyrillic-ext-400.woff2',
  '/siios/assets/vendor/fonts/jetbrains-mono-greek-400.woff2',
  '/siios/assets/vendor/fonts/jetbrains-mono-latin-400.woff2',
  '/siios/assets/vendor/fonts/jetbrains-mono-latin-ext-400.woff2',
  '/siios/assets/vendor/fonts/jetbrains-mono-vietnamese-400.woff2',
  '/siios/assets/vendor/fonts/material-symbols-outlined.woff2',
  '/siios/assets/vendor/fonts/overpass-mono-cyrillic-400.woff2',
  '/siios/assets/vendor/fonts/overpass-mono-cyrillic-ext-400.woff2',
  '/siios/assets/vendor/fonts/overpass-mono-latin-400.woff2',
  '/siios/assets/vendor/fonts/overpass-mono-latin-ext-400.woff2',
  '/siios/assets/vendor/fonts/overpass-mono-vietnamese-400.woff2',
  '/siios/assets/vendor/fonts/space-grotesk-latin-400.woff2',
  '/siios/assets/vendor/fonts/space-grotesk-latin-ext-400.woff2',
  '/siios/assets/vendor/fonts/space-grotesk-vietnamese-400.woff2'
];
// app-assets>>

const STATIC_ASSETS = [
  '/siios/',
  '/siios/index.html',
  '/siios/css/shared.css',
  '/siios/css/ios.css',
  '/siios/css/kakao.css',
  '/siios/css/notion-tokens.css',
  '/siios/css/claude-tokens.css',
  '/siios/js/app.js',
  '/siios/js/router.js',
  '/siios/js/db.js',
  '/siios/js/api.js',
  '/siios/js/components.js',
  '/siios/js/lockscreen.js',
  '/siios/js/homescreen.js',
  '/siios/js/debug-logger.js',
  '/siios/js/scroll-handler.js',
  '/siios/js/activity-interceptor.js',
  '/siios/js/apps/registry.js',
  '/siios/js/apps/chats/index.js',
  '/siios/js/apps/chats/chat.js',
  '/siios/js/apps/world-info/index.js',
  '/siios/js/apps/world-info/entry-editor.js',
  '/siios/js/apps/settings/index.js',
  '/siios/js/apps/settings/api-config.js',
  '/siios/js/apps/memory/index.js',
  '/siios/js/core/embedding/index.js',
  '/siios/js/core/memory-system/index.js',
  '/siios/manifest.json'
];

// 推播：關掉 App 也收得到（設定 → 推播通知）
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data.json(); } catch (_) { /* 沒帶內容也要跳通知（iOS 規定） */ }
  event.waitUntil(self.registration.showNotification(data.title || 'SIIOS', {
    body: data.body || '你有一則新通知', icon: '/siios/assets/icons/icon-192.png', tag: data.id, data: { url: data.url || '' }
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = '/siios/' + (event.notification.data?.url || '');
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (windows) => {
    const open = windows.find((w) => new URL(w.url).pathname.startsWith('/siios/'));
    if (!open) return self.clients.openWindow(url);
    await open.focus();
    if (event.notification.data?.url) await open.navigate(url).catch(() => {});
  }));
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'FORCE_UPDATE') {
    console.log('[SW] Force update requested');
    self.skipWaiting();
  }
  if (event.data && event.data.type === 'SKIP_WAITING') {
    console.log('[SW] Skip waiting via message');
    self.skipWaiting();
  }
});

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('[SW] Caching static assets');
        // cache: 'reload'＝不用瀏覽器自己的 HTTP 快取（GitHub Pages 的檔案會在瀏覽器留 10 分鐘），確保新版快取放的是剛部署的檔案
        const fresh = (u) => new Request(u, { cache: 'reload' });
        return cache.addAll(STATIC_ASSETS.map(fresh)).then(() =>
          // 全部 App 的程式碼、樣式、字型也一併快取，離線時每個功能都開得起來（個別檔案失敗不影響安裝）
          Promise.allSettled(APP_ASSETS.map((u) => cache.add(fresh(u)))));
      })
      .then(() => {
        console.log('[SW] Skip waiting');
        return self.skipWaiting();
      })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          // my: 開頭的是訂製版（同一個網址、共用快取），清掉它就離線打不開了
          .filter((name) => name !== CACHE_NAME && !name.startsWith('my:'))
          .map((name) => {
            console.log('[SW] Deleting old cache:', name);
            return caches.delete(name);
          })
      );
    }).then(() => {
      console.log('[SW] Claiming clients');
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  
  if (request.method !== 'GET') {
    return;
  }

  if (url.origin !== location.origin) {
    return;
  }

  // Navigation（HTML 頁面）：network-first，確保每次打開都抓到最新版
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(request, clone);
          });
          return response;
        })
        .catch(() => {
          return caches.match(request).then((cached) => {
            return cached || caches.match('/siios/index.html');
          });
        })
    );
    return;
  }
  
  event.respondWith(
    caches.match(request)
      .then((cachedResponse) => {
        if (cachedResponse) {
          if (cachedResponse.status !== 200) {
            console.log('[SW] Ignoring cached error response:', request.url, 'status:', cachedResponse.status);
            return fetch(request).then((networkResponse) => {
              if (networkResponse && networkResponse.status === 200) {
                const responseToCache = networkResponse.clone();
                caches.open(CACHE_NAME).then((cache) => {
                  cache.put(request, responseToCache);
                });
              }
              return networkResponse;
            });
          }
          console.log('[SW] Serving from cache:', request.url);
          return cachedResponse;
        }
        
        console.log('[SW] Fetching from network:', request.url);
        return fetch(request)
          .then((response) => {
            if (!response || response.status !== 200) {
              return response;
            }
            
            const responseToCache = response.clone();
            caches.open(CACHE_NAME)
              .then((cache) => {
                cache.put(request, responseToCache);
              });
            
            return response;
          })
          .catch((error) => {
            console.error('[SW] Fetch failed:', error);
            // 離線：index.html 載入的是帶版本參數的網址（css/shared.css?v=…、js/app.js?v=…），預先快取的是不帶參數的，所以忽略查詢字串再找一次
            return caches.match(request, { ignoreSearch: true }).then((fallback) => {
              if (fallback) return fallback;
              if (request.destination === 'document') {
                return caches.match('/siios/index.html');
              }
              return new Response('Offline', { status: 503 });
            });
          });
      })
  );
});
