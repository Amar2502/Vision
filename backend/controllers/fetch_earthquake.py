import time
from datetime import datetime, timezone, timedelta
from typing import List
import httpx
from models import earthquakeEvent

async def fetch_earthquake():

    start = time.time()

    now = datetime.now(timezone.utc)
    params = {
        "format": "geojson",
        "starttime": (now - timedelta(days=1)).isoformat(),
        "endtime": now.isoformat(),
    }   

    earthquakes: List[earthquakeEvent] = []

    async with httpx.AsyncClient() as client:
        response = await client.get(
            "https://earthquake.usgs.gov/fdsnws/event/1/query",
            params=params
        )

        if response.status_code != 200:
            return {
                "earthquakes": [],
                "message": "Failed to fetch earthquake data"
            }

        data = response.json()

    for feature in data["features"]:

        if feature["properties"]["mag"] and feature["properties"]["mag"] >= 2.5:
            response_feed = earthquakeEvent(
                magnitude=feature["properties"]["mag"],
                place=feature["properties"]["place"],
                time=feature["properties"]["time"],
                felt=feature["properties"]["felt"],
                cdi=feature["properties"]["cdi"],
                coordinates=feature["geometry"]["coordinates"]
            )
        
            earthquakes.append(response_feed)

    print(f"Time taken for Earthquake: {time.time() - start} seconds")

    return {
        "earthquakes": earthquakes,
        "message": "Earthquake data fetched successfully"
    }