import os


os.environ.setdefault("JWT_SECRET_KEY", "test-" + ("x" * 64))
os.environ.setdefault("GOOGLE_API_KEY", "test-google-key")
os.environ.setdefault("TAVILY_API_KEY", "test-tavily-key")
