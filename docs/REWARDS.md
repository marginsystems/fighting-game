# Last Rites rewarded ad preview

Open the [test player](https://last-rites-h5.openwebarcade.com/?h5=test) in a fresh tab. On the title screen, **Gold health bars** checks availability. Google loads only on that request. **Watch test ad** appears when Google offers one. Any menu choice can still be made for free. Starting the ad mutes the game, freezes the title demo and suspends menu controls until the ad closes. Only a completed view equips the gold bars. Low health, damage and all fight rules stay the same.

One start uses the tab's allowance, even if skipped. Reloading the game or changing stages in that tab preserves the limit and any earned theme. A blocked script, unavailable session storage or no fill gives no reward and leaves the menu playable. Very small layouts omit the optional control. For a local check, use the same query on the loopback Vite server. Standalone copies do not report play logs.

The [control player](https://last-rites-h5.openwebarcade.com/?h5=control) uses the same isolated host with the offer disabled. Ordinary visits use the standard Arcade sandbox. Only the test build path may load the Google script. Every placement uses [Google H5 test mode](https://developers.google.com/ad-placement/docs/test) and type `reward`. No URL enables live ads.

The host receives cumulative `owa: 'play-log'` checkpoints. The Last Rites admin tab compares median active seconds per visit, offers, starts, completed views and rewards claimed. Active time counts visible play, including training and open-world play. It excludes menus, pauses, entrances, replays, background time and ad breaks. Visits without a fight contribute zero. No personal identifiers are added by the game.
