"""
Weather Prediction Flask Application
=====================================
Integrates OpenWeather API to fetch real-time weather and 5-day forecast.

HOW TO ADD YOUR API KEY:
  Set OPENWEATHER_API_KEY below (replace "YOUR_API_KEY_HERE") or
  set it as an environment variable: set OPENWEATHER_API_KEY=your_key
"""

import os
import requests
from flask import Flask, render_template, request, jsonify
from datetime import datetime

app = Flask(__name__)

# ─── API Configuration ────────────────────────────────────────────────────────
# Replace "YOUR_API_KEY_HERE" with your OpenWeatherMap API key.
# Get a free key at: https://openweathermap.org/api
API_KEY = os.environ.get("OPENWEATHER_API_KEY", "")
BASE_URL = "https://api.openweathermap.org/data/2.5"

# ─── Helper Functions ─────────────────────────────────────────────────────────

def fetch_current_weather(city: str = None, lat: float = None, lon: float = None):
    """Fetch current weather by city name or lat/lon coordinates."""
    try:
        if lat is not None and lon is not None:
            params = {"lat": lat, "lon": lon, "appid": API_KEY, "units": "metric"}
        else:
            params = {"q": city, "appid": API_KEY, "units": "metric"}

        resp = requests.get(f"{BASE_URL}/weather", params=params, timeout=10)

        if resp.status_code == 401:
            return None, "Invalid API key. Please set a valid OpenWeather API key."
        if resp.status_code == 404:
            return None, f"City '{city}' not found. Please check the city name."
        if resp.status_code != 200:
            return None, f"Weather service error (HTTP {resp.status_code}). Try again later."

        data = resp.json()
        weather = {
            "city":        data["name"],
            "country":     data["sys"]["country"],
            "temp":        round(data["main"]["temp"]),
            "feels_like":  round(data["main"]["feels_like"]),
            "humidity":    data["main"]["humidity"],
            "wind_speed":  round(data["wind"]["speed"] * 3.6, 1),  # m/s → km/h
            "condition":   data["weather"][0]["main"],
            "description": data["weather"][0]["description"].title(),
            "icon":        data["weather"][0]["icon"],
            "sunrise":     datetime.fromtimestamp(data["sys"]["sunrise"]).strftime("%H:%M"),
            "sunset":      datetime.fromtimestamp(data["sys"]["sunset"]).strftime("%H:%M"),
            "pressure":    data["main"]["pressure"],
            "visibility":  round(data.get("visibility", 0) / 1000, 1),  # m → km
            "lat":         data["coord"]["lat"],
            "lon":         data["coord"]["lon"],
        }
        return weather, None

    except requests.exceptions.ConnectionError:
        return None, "Network error. Please check your internet connection."
    except requests.exceptions.Timeout:
        return None, "Request timed out. Please try again."
    except Exception as e:
        return None, f"Unexpected error: {str(e)}"


def fetch_forecast(lat: float, lon: float):
    """Fetch 5-day / 3-hour forecast and condense to daily summaries."""
    try:
        params = {"lat": lat, "lon": lon, "appid": API_KEY, "units": "metric", "cnt": 40}
        resp = requests.get(f"{BASE_URL}/forecast", params=params, timeout=10)
        if resp.status_code != 200:
            return []

        raw = resp.json()["list"]
        days = {}  # key: date string

        for item in raw:
            date_str = item["dt_txt"].split(" ")[0]
            if date_str not in days:
                days[date_str] = {
                    "date":      datetime.strptime(date_str, "%Y-%m-%d").strftime("%a, %b %d"),
                    "temps":     [],
                    "condition": item["weather"][0]["main"],
                    "icon":      item["weather"][0]["icon"],
                    "description": item["weather"][0]["description"].title(),
                }
            days[date_str]["temps"].append(item["main"]["temp"])

        forecast = []
        for day in list(days.values())[1:6]:   # skip today, show next 5 days
            forecast.append({
                "date":        day["date"],
                "max_temp":    round(max(day["temps"])),
                "min_temp":    round(min(day["temps"])),
                "condition":   day["condition"],
                "icon":        day["icon"],
                "description": day["description"],
            })

        return forecast

    except Exception:
        return []


# ─── Routes ───────────────────────────────────────────────────────────────────

@app.route("/")
def index():
    """Home page with the search form."""
    now = datetime.now().strftime("%A, %B %d, %Y")
    return render_template("index.html", current_date=now)


@app.route("/weather", methods=["GET", "POST"])
def weather():
    """Fetch weather for a city and render the result page."""
    city  = request.form.get("city", "").strip() or request.args.get("city", "").strip()
    error = None
    weather_data = None
    forecast_data = []

    if not city:
        error = "Please enter a city name."
    else:
        weather_data, error = fetch_current_weather(city=city)
        if weather_data:
            forecast_data = fetch_forecast(weather_data["lat"], weather_data["lon"])

    now = datetime.now().strftime("%A, %B %d, %Y  |  %I:%M %p")
    return render_template(
        "result.html",
        weather=weather_data,
        forecast=forecast_data,
        error=error,
        city_input=city,
        current_datetime=now,
    )


@app.route("/weather/coords")
def weather_by_coords():
    """AJAX endpoint: fetch weather by lat/lon (geolocation)."""
    try:
        lat = float(request.args.get("lat"))
        lon = float(request.args.get("lon"))
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid coordinates."}), 400

    weather_data, error = fetch_current_weather(lat=lat, lon=lon)
    if error:
        return jsonify({"error": error}), 400

    forecast_data = fetch_forecast(weather_data["lat"], weather_data["lon"])
    return jsonify({"weather": weather_data, "forecast": forecast_data})


@app.route("/api/suggestions")
def city_suggestions():
    """Semantic search: return up to 5 city suggestions via Geocoding API."""
    query = request.args.get("q", "").strip()
    if not query or len(query) < 2:
        return jsonify([])

    try:
        params = {"q": query, "limit": 5, "appid": API_KEY}
        resp = requests.get(
            "https://api.openweathermap.org/geo/1.0/direct",
            params=params, timeout=5
        )
        if resp.status_code != 200:
            return jsonify([])

        results = []
        seen = set()
        for item in resp.json():
            # Build a unique display label: City, State, Country
            name    = item.get("name", "")
            state   = item.get("state", "")
            country = item.get("country", "")
            label   = f"{name}, {state}, {country}" if state else f"{name}, {country}"
            # Avoid duplicates
            key = label.lower()
            if key in seen:
                continue
            seen.add(key)
            results.append({
                "label":   label,
                "city":    name,
                "country": country,
                "lat":     item["lat"],
                "lon":     item["lon"],
            })
        return jsonify(results)

    except Exception:
        return jsonify([])


# ─── Entry Point ──────────────────────────────────────────────────────────────

if __name__ == "__main__":
    if API_KEY == "YOUR_API_KEY_HERE":
        print("\n⚠️  WARNING: No API key set!")
        print("   Edit app.py and replace 'YOUR_API_KEY_HERE' with your OpenWeather API key.")
        print("   Get a free key at: https://openweathermap.org/api\n")
    app.run(debug=True, port=5000)
