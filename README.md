<p><img src="docs/icon.svg" alt="" width="72" height="72"></p>

# Maps Timeline to Video

Turn your Google Maps Timeline into a 3D satellite flyover video. It is one HTML file that runs in your browser. There is no server and no account, and your file is never uploaded.

**[Open the app](https://abhaykpatel4.github.io/maps-timeline-to-video/)**

![The app with a sample trip, the period chart and the video settings](docs/img/app.jpg)

The trip in the picture is made up. Press **Try a sample trip** to open it.

## What it does

- **Finds your trips** and names the towns on them. Or choose a year, month or any dates on the chart.
- **You choose what goes in.** Combine trips, add another period, and take single journeys out or keep them in.
- **Plan a trip.** Add places by name, on the map or by coordinates, set the nights and how you travel, and watch it as a video before you go. Car, bus, motorcycle, cycling and walking follow real roads. Add notes to each stop, and save or open plans as a file or a CSV spreadsheet.
- **Reels, Status and YouTube** shapes: 9:16, 4:5, 1:1 and 16:9, up to 4K, from 10 seconds to 10 minutes.
- **Moving camera** that zooms in at stops and out on the way, with 3D mountains. Choose gentle, lively or dramatic moves, and set the zoom, tilt and time at each place.
- **Map styles**: satellite, with only major cities, with all labels, streets or dark.
- **Vehicle icons**, if you switch them on, for car, bus, train, flight, motorcycle, cycling, walking and boat.
- **Gaps are joined.** A dotted line shows where no route was recorded.
- **Your own music**, looped or cut to fit, with a fade at the end.
- **Home stays private.** The last 2 km around home are left out unless you switch that off.
- **Other downloads**: a KML tour for Google Earth, GPX and GeoJSON.

## Start

1. Export your Timeline.
   - Android: **Settings, Location, Location services, Timeline, Export Timeline data**.
   - iPhone: in Google Maps, tap your profile picture, then **Your Timeline**, the **⋯** menu, **Location and privacy settings**, **Export Timeline data**.
2. Open the app in Chrome or Edge on a computer and drop the file in.
3. Choose a trip. Press **Add** beside another trip to combine them, or open **Journeys** to take parts out. Press **Play** to preview, then **Download MP4**.

Older Google Takeout files, GPX, KML with times, and CSV with latitude, longitude and time also work.

Making the video takes longer than watching it, often several times longer. Keep the tab visible until it finishes. Videos over about 400 MB ask where to save first, because they are written straight to disk.

See [what changed](CHANGELOG.md) in each version.

## Plan a trip

1. Press **Plan a trip** and add places by name, by tapping the map, or by pasting coordinates.
2. Set the start date, the nights in each place and how you travel between them.
3. Drag a number to change the order.
4. Press **Add note** for hotels, bookings or things to see. Notes appear in the video at that stop.
5. Press **Play**, then **Download MP4**. **Save plan** or **Save as CSV** keeps it for later.

A plan can also start as a spreadsheet saved as CSV. It needs a **Place** column. Nights, Arrive, Leave, Travel by, Notes, Latitude and Longitude are optional. Travel times leave out traffic and breaks; those for trains, flights and ferries are estimates.

## Your data

Your points, dates and music stay in the browser and are forgotten when you close the page. Map pictures are downloaded from Esri and Amazon as you view an area, so those services can see which areas you look at. If you plan a trip by road, the places in that plan go to the free [OpenStreetMap routing service](https://routing.openstreetmap.de) to find the roads; nothing from a recorded timeline is sent there.

## Develop

Plain JavaScript in `src`, packed into one file. Needs Python 3 and, for the test, Node.

```
python src/build.py docs/index.html
node tests/test_data.js
```

## Credits

[MapLibre GL JS](https://github.com/maplibre/maplibre-gl-js) (BSD-3-Clause), [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) (MIT), Material Icons (Apache 2.0) and [Natural Earth](https://www.naturalearthdata.com) (public domain); see [THIRD_PARTY.md](THIRD_PARTY.md). Imagery by Esri, Maxar and Earthstar Geographics; terrain by Mapzen on AWS. Road routes © OpenStreetMap contributors, by OSRM and FOSSGIS. Keep the credit line in your videos, and check Esri's terms before commercial use.

Google Maps is a trademark of Google LLC. This project is independent and not endorsed by it.

## Licence

[MIT](LICENSE). The bundled software keeps its own licences.

## Contact

Report problems under [Issues](../../issues), or write to abhaykpatel3@gmail.com. Issues are public, so leave out your location file and home address.
