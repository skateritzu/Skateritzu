from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, List
import asyncio
import httpx
import json
import time
import os
import uuid
from pathlib import Path
from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
from datetime import datetime
import logging

# Load environment variables
load_dotenv()

# Configuration
class SunoConfig:
    def __init__(self):
        self.api_key = os.getenv("SUNO_API_KEY")
        self.base_url = os.getenv("SUNO_BASE_URL", "https://api.sunoapi.org/api/v1")
        self.max_generation_time = int(os.getenv("MAX_GENERATION_TIME", "300"))
        self.download_directory = os.getenv("DOWNLOAD_DIRECTORY", "./generated_music")
        
        if not self.api_key:
            raise ValueError("SUNO_API_KEY environment variable is required")

config = SunoConfig()

# Create FastAPI app
app = FastAPI(
    title="Skateritzu AI Music Generator",
    description="Generate music from lyrics and style descriptions using Suno AI",
    version="1.0.0"
)

# Add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# MongoDB setup
client = AsyncIOMotorClient(os.getenv("MONGO_URL"))
db = client.skateritzu

# Ensure download directory exists
os.makedirs(config.download_directory, exist_ok=True)

# Pydantic models
class MusicGenerationRequest(BaseModel):
    lyrics: str
    style: str
    title: Optional[str] = None
    instrumental: bool = False

class MusicGenerationResponse(BaseModel):
    task_id: str
    message: str
    estimated_completion_time: int

class GenerationStatus(BaseModel):
    status: str
    progress: Optional[int] = None
    audio_url: Optional[str] = None
    message: str

# Suno AI Client
class SunoClient:
    def __init__(self, api_key: str, base_url: str):
        self.api_key = api_key
        self.base_url = base_url
        self.headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json"
        }
    
    async def generate_music(self, request: MusicGenerationRequest) -> dict:
        """Generate music using Suno AI API"""
        payload = {
            "prompt": request.lyrics,
            "tags": request.style,
            "title": request.title or "Generated Song",
            "make_instrumental": request.instrumental,
            "model": "chirp-v3-5"
        }
        
        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                response = await client.post(
                    f"{self.base_url}/generate",
                    headers=self.headers,
                    json=payload
                )
                
                if response.status_code == 200:
                    return response.json()
                else:
                    raise HTTPException(
                        status_code=response.status_code,
                        detail=f"Suno API error: {response.text}"
                    )
        except httpx.TimeoutException:
            raise HTTPException(
                status_code=504,
                detail="Request timeout - music generation service unavailable"
            )
        except Exception as e:
            raise HTTPException(
                status_code=500,
                detail=f"Music generation failed: {str(e)}"
            )
    
    async def get_generation_status(self, task_id: str) -> dict:
        """Check the status of a music generation task"""
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.get(
                    f"{self.base_url}/get/{task_id}",
                    headers=self.headers
                )
                
                if response.status_code == 200:
                    return response.json()
                else:
                    raise HTTPException(
                        status_code=response.status_code,
                        detail=f"Status check failed: {response.text}"
                    )
        except Exception as e:
            raise HTTPException(
                status_code=500,
                detail=f"Status check failed: {str(e)}"
            )
    
    async def download_audio(self, audio_url: str, filename: str) -> str:
        """Download generated audio file"""
        local_path = os.path.join(config.download_directory, filename)
        
        try:
            async with httpx.AsyncClient(timeout=120.0) as client:
                response = await client.get(audio_url)
                
                if response.status_code == 200:
                    with open(local_path, 'wb') as f:
                        f.write(response.content)
                    return local_path
                else:
                    raise HTTPException(
                        status_code=500,
                        detail="Failed to download generated audio"
                    )
        except Exception as e:
            raise HTTPException(
                status_code=500,
                detail=f"Download failed: {str(e)}"
            )

# Initialize Suno client
suno_client = SunoClient(config.api_key, config.base_url)

# API Endpoints
@app.get("/api/health")
async def health_check():
    """Health check endpoint"""
    return {
        "status": "healthy",
        "timestamp": datetime.utcnow().isoformat(),
        "service": "Skateritzu AI Music Generator"
    }

@app.post("/api/generate-music", response_model=MusicGenerationResponse)
async def generate_music_endpoint(request: MusicGenerationRequest):
    """Generate music from lyrics and style description"""
    try:
        # Validate input
        if len(request.lyrics.strip()) < 10:
            raise HTTPException(
                status_code=400,
                detail="Lyrics must be at least 10 characters long"
            )
        
        if len(request.lyrics) > 3000:
            raise HTTPException(
                status_code=400,
                detail="Lyrics exceed maximum length of 3000 characters"
            )
        
        if len(request.style.strip()) < 2:
            raise HTTPException(
                status_code=400,
                detail="Musical style must be provided"
            )
        
        # Generate music using Suno AI
        result = await suno_client.generate_music(request)
        
        # Handle different response formats from Suno AI
        if isinstance(result, list) and len(result) > 0:
            task_data = result[0]
            task_id = task_data.get("id", str(uuid.uuid4()))
        elif isinstance(result, dict):
            task_id = result.get("id", result.get("taskId", str(uuid.uuid4())))
        else:
            task_id = str(uuid.uuid4())
        
        # Store generation request in database
        generation_doc = {
            "task_id": task_id,
            "lyrics": request.lyrics,
            "style": request.style,
            "title": request.title,
            "instrumental": request.instrumental,
            "status": "processing",
            "created_at": datetime.utcnow(),
            "completed_at": None,
            "audio_url": None,
            "local_path": None
        }
        
        await db.generations.insert_one(generation_doc)
        
        return MusicGenerationResponse(
            task_id=task_id,
            message="Music generation started successfully! This may take 2-3 minutes.",
            estimated_completion_time=180
        )
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Internal server error: {str(e)}"
        )

@app.get("/api/generation-status/{task_id}")
async def check_generation_status(task_id: str):
    """Check the status of a music generation task"""
    try:
        # Check database first
        db_record = await db.generations.find_one({"task_id": task_id})
        if not db_record:
            raise HTTPException(
                status_code=404,
                detail="Generation task not found"
            )
        
        # If already completed, return cached status
        if db_record.get("status") == "completed" and db_record.get("audio_url"):
            return GenerationStatus(
                status="completed",
                progress=100,
                audio_url=db_record["audio_url"],
                message="Music generation completed successfully!"
            )
        
        # Check with Suno AI API
        try:
            status_result = await suno_client.get_generation_status(task_id)
            
            # Handle different response formats
            if isinstance(status_result, list) and len(status_result) > 0:
                status_data = status_result[0]
            elif isinstance(status_result, dict):
                status_data = status_result
            else:
                status_data = {}
            
            # Extract status information
            api_status = status_data.get("status", "processing")
            audio_url = status_data.get("audio_url")
            
            # Update database if completed
            if api_status == "complete" and audio_url:
                await db.generations.update_one(
                    {"task_id": task_id},
                    {
                        "$set": {
                            "status": "completed",
                            "audio_url": audio_url,
                            "completed_at": datetime.utcnow()
                        }
                    }
                )
                
                return GenerationStatus(
                    status="completed",
                    progress=100,
                    audio_url=audio_url,
                    message="Music generation completed successfully!"
                )
            elif api_status in ["processing", "queuing"]:
                return GenerationStatus(
                    status="processing",
                    progress=50,
                    message="Your music is being generated... Please wait."
                )
            else:
                return GenerationStatus(
                    status="processing",
                    progress=25,
                    message="Music generation in progress..."
                )
                
        except Exception as api_error:
            # If API check fails, return processing status
            return GenerationStatus(
                status="processing",
                progress=30,
                message="Music generation in progress... Please check back in a moment."
            )
            
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Status check failed: {str(e)}"
        )

@app.get("/api/download/{task_id}")
async def download_generated_music(task_id: str):
    """Download completed music file"""
    try:
        # Check database for completed generation
        db_record = await db.generations.find_one({"task_id": task_id})
        if not db_record:
            raise HTTPException(
                status_code=404,
                detail="Generation task not found"
            )
        
        # Check if we have a local file already
        if db_record.get("local_path") and os.path.exists(db_record["local_path"]):
            return FileResponse(
                path=db_record["local_path"],
                media_type="audio/mpeg",
                filename=f"skateritzu-{task_id}.mp3",
                headers={"Content-Disposition": f"attachment; filename=skateritzu-{task_id}.mp3"}
            )
        
        # If no local file, check if we have audio URL
        audio_url = db_record.get("audio_url")
        if not audio_url:
            # Try to get status and audio URL from API
            try:
                status_result = await suno_client.get_generation_status(task_id)
                if isinstance(status_result, list) and len(status_result) > 0:
                    audio_url = status_result[0].get("audio_url")
                elif isinstance(status_result, dict):
                    audio_url = status_result.get("audio_url")
            except:
                pass
        
        if not audio_url:
            raise HTTPException(
                status_code=202,
                detail="Music generation still in progress. Please try again in a few moments."
            )
        
        # Download and cache the file
        filename = f"skateritzu-{task_id}.mp3"
        local_path = await suno_client.download_audio(audio_url, filename)
        
        # Update database with local path
        await db.generations.update_one(
            {"task_id": task_id},
            {"$set": {"local_path": local_path}}
        )
        
        return FileResponse(
            path=local_path,
            media_type="audio/mpeg",
            filename=filename,
            headers={"Content-Disposition": f"attachment; filename={filename}"}
        )
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Download failed: {str(e)}"
        )

@app.get("/api/recent-generations")
async def get_recent_generations(limit: int = 10):
    """Get recent music generations"""
    try:
        cursor = db.generations.find(
            {},
            {"_id": 0}
        ).sort("created_at", -1).limit(limit)
        
        generations = await cursor.to_list(length=limit)
        return {"generations": generations}
        
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to fetch recent generations: {str(e)}"
        )

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001)