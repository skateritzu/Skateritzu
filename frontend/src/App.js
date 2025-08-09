import React, { useState, useEffect } from 'react';
import { Button } from './components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './components/ui/card';
import { Textarea } from './components/ui/textarea';
import { Input } from './components/ui/input';
import { Label } from './components/ui/label';
import { Badge } from './components/ui/badge';
import { Progress } from './components/ui/progress';
import { Separator } from './components/ui/separator';
import { Music, Download, Loader2, Sparkles, Headphones, Play, Pause } from 'lucide-react';
import './App.css';

function App() {
  const [lyrics, setLyrics] = useState('');
  const [style, setStyle] = useState('');
  const [title, setTitle] = useState('');
  const [instrumental, setInstrumental] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [currentTask, setCurrentTask] = useState(null);
  const [generationStatus, setGenerationStatus] = useState(null);
  const [recentGenerations, setRecentGenerations] = useState([]);
  const [progress, setProgress] = useState(0);

  const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8001';

  // Fetch recent generations on component mount
  useEffect(() => {
    fetchRecentGenerations();
  }, []);

  // Poll for generation status
  useEffect(() => {
    let interval;
    if (currentTask && isGenerating) {
      interval = setInterval(async () => {
        try {
          const response = await fetch(`${BACKEND_URL}/api/generation-status/${currentTask}`);
          const data = await response.json();
          
          setGenerationStatus(data);
          setProgress(data.progress || 0);
          
          if (data.status === 'completed') {
            setIsGenerating(false);
            setProgress(100);
            fetchRecentGenerations(); // Refresh the list
          }
        } catch (error) {
          console.error('Error checking status:', error);
        }
      }, 3000);
    }
    
    return () => clearInterval(interval);
  }, [currentTask, isGenerating, BACKEND_URL]);

  const fetchRecentGenerations = async () => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/recent-generations`);
      const data = await response.json();
      setRecentGenerations(data.generations || []);
    } catch (error) {
      console.error('Error fetching recent generations:', error);
    }
  };

  const handleGenerate = async () => {
    if (!lyrics.trim() || !style.trim()) {
      alert('Please provide both lyrics and musical style');
      return;
    }

    setIsGenerating(true);
    setProgress(0);
    setGenerationStatus({ message: 'Initializing music generation...', status: 'processing' });

    try {
      const response = await fetch(`${BACKEND_URL}/api/generate-music`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          lyrics: lyrics.trim(),
          style: style.trim(),
          title: title.trim() || null,
          instrumental: instrumental
        }),
      });

      const data = await response.json();

      if (response.ok) {
        setCurrentTask(data.task_id);
        setProgress(10);
        setGenerationStatus({ 
          message: data.message, 
          status: 'processing',
          progress: 10 
        });
      } else {
        throw new Error(data.detail || 'Generation failed');
      }
    } catch (error) {
      console.error('Error generating music:', error);
      alert('Failed to generate music: ' + error.message);
      setIsGenerating(false);
      setProgress(0);
    }
  };

  const handleDownload = async (taskId) => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/download/${taskId}`);
      
      if (response.ok) {
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        a.download = `skateritzu-${taskId}.mp3`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
      } else {
        const errorData = await response.json();
        alert(errorData.detail || 'Download failed');
      }
    } catch (error) {
      console.error('Error downloading:', error);
      alert('Download failed: ' + error.message);
    }
  };

  const popularStyles = [
    'Pop Rock', 'Hip Hop', 'Electronic', 'Acoustic Folk', 'Jazz', 'R&B',
    'Country', 'Reggae', 'Classical', 'Blues', 'Indie Rock', 'EDM'
  ];

  const handleStyleClick = (selectedStyle) => {
    setStyle(selectedStyle);
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleString();
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-purple-900 to-gray-900">
      {/* Header */}
      <header className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-purple-600/20 to-pink-600/20"></div>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="text-center">
            <div className="flex items-center justify-center mb-6">
              <div className="relative">
                <Music className="h-16 w-16 text-purple-400 animate-pulse" />
                <Sparkles className="h-6 w-6 text-pink-400 absolute -top-2 -right-2 animate-bounce" />
              </div>
            </div>
            <h1 className="text-5xl md:text-7xl font-bold text-white mb-4 tracking-tight">
              <span className="bg-gradient-to-r from-purple-400 via-pink-400 to-purple-400 bg-clip-text text-transparent">
                skateritzu
              </span>
              <span className="text-white"> ai</span>
            </h1>
            <p className="text-xl text-gray-300 max-w-2xl mx-auto leading-relaxed">
              Transform your lyrics and musical vision into professional-quality songs using advanced AI
            </p>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Generation Form */}
          <div className="lg:col-span-2">
            <Card className="bg-gray-800/50 border-gray-700 backdrop-blur-sm">
              <CardHeader>
                <CardTitle className="text-2xl text-white flex items-center gap-2">
                  <Headphones className="h-6 w-6 text-purple-400" />
                  Create Your Music
                </CardTitle>
                <CardDescription className="text-gray-400">
                  Enter your lyrics and choose a musical style to generate your unique song
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                
                {/* Title Input */}
                <div className="space-y-2">
                  <Label htmlFor="title" className="text-white font-medium">
                    Song Title (Optional)
                  </Label>
                  <Input
                    id="title"
                    placeholder="Enter a title for your song..."
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="bg-gray-700/50 border-gray-600 text-white placeholder-gray-400 focus:border-purple-400"
                    disabled={isGenerating}
                  />
                </div>

                {/* Lyrics Input */}
                <div className="space-y-2">
                  <Label htmlFor="lyrics" className="text-white font-medium">
                    Lyrics *
                  </Label>
                  <Textarea
                    id="lyrics"
                    placeholder="Write your song lyrics here... (minimum 10 characters)"
                    value={lyrics}
                    onChange={(e) => setLyrics(e.target.value.slice(0, 3000))}
                    className="bg-gray-700/50 border-gray-600 text-white placeholder-gray-400 min-h-[150px] focus:border-purple-400 resize-none"
                    disabled={isGenerating}
                  />
                  <div className="text-right text-sm text-gray-400">
                    {lyrics.length}/3000 characters
                  </div>
                </div>

                {/* Style Input */}
                <div className="space-y-3">
                  <Label htmlFor="style" className="text-white font-medium">
                    Musical Style *
                  </Label>
                  <Input
                    id="style"
                    placeholder="e.g., Pop Rock, Hip Hop, Acoustic Folk..."
                    value={style}
                    onChange={(e) => setStyle(e.target.value)}
                    className="bg-gray-700/50 border-gray-600 text-white placeholder-gray-400 focus:border-purple-400"
                    disabled={isGenerating}
                  />
                  
                  {/* Popular Styles */}
                  <div className="space-y-2">
                    <Label className="text-sm text-gray-400">Popular Styles:</Label>
                    <div className="flex flex-wrap gap-2">
                      {popularStyles.map((popularStyle) => (
                        <Badge
                          key={popularStyle}
                          variant="outline"
                          className="cursor-pointer hover:bg-purple-600/20 hover:border-purple-400 border-gray-600 text-gray-300 transition-colors"
                          onClick={() => handleStyleClick(popularStyle)}
                        >
                          {popularStyle}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Instrumental Toggle */}
                <div className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    id="instrumental"
                    checked={instrumental}
                    onChange={(e) => setInstrumental(e.target.checked)}
                    className="w-4 h-4 text-purple-600 bg-gray-700 border-gray-600 rounded focus:ring-purple-500"
                    disabled={isGenerating}
                  />
                  <Label htmlFor="instrumental" className="text-white">
                    Generate instrumental version (no vocals)
                  </Label>
                </div>

                {/* Generate Button */}
                <Button
                  onClick={handleGenerate}
                  disabled={isGenerating || !lyrics.trim() || lyrics.length < 10 || !style.trim()}
                  className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white font-semibold py-3 transition-all duration-200 transform hover:scale-[1.02]"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Generating Music...
                    </>
                  ) : (
                    <>
                      <Music className="mr-2 h-4 w-4" />
                      Generate Music
                    </>
                  )}
                </Button>

                {/* Generation Status */}
                {isGenerating && generationStatus && (
                  <Card className="bg-gray-700/30 border-gray-600">
                    <CardContent className="pt-6">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-white font-medium">Generation Progress</span>
                          <span className="text-purple-400">{progress}%</span>
                        </div>
                        <Progress value={progress} className="h-2" />
                        <p className="text-gray-300 text-sm">{generationStatus.message}</p>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Download Section */}
                {currentTask && generationStatus?.status === 'completed' && (
                  <Card className="bg-green-900/20 border-green-600">
                    <CardContent className="pt-6">
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="text-white font-semibold">Music Ready!</h3>
                          <p className="text-green-400 text-sm">Your song has been generated successfully</p>
                        </div>
                        <Button
                          onClick={() => handleDownload(currentTask)}
                          className="bg-green-600 hover:bg-green-700 text-white"
                        >
                          <Download className="mr-2 h-4 w-4" />
                          Download MP3
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Recent Generations Sidebar */}
          <div className="lg:col-span-1">
            <Card className="bg-gray-800/50 border-gray-700 backdrop-blur-sm sticky top-8">
              <CardHeader>
                <CardTitle className="text-xl text-white flex items-center gap-2">
                  <Music className="h-5 w-5 text-purple-400" />
                  Recent Generations
                </CardTitle>
                <CardDescription className="text-gray-400">
                  Your previously generated songs
                </CardDescription>
              </CardHeader>
              <CardContent>
                {recentGenerations.length === 0 ? (
                  <div className="text-center py-8">
                    <Music className="h-12 w-12 text-gray-600 mx-auto mb-3" />
                    <p className="text-gray-400">No songs generated yet</p>
                    <p className="text-gray-500 text-sm">Create your first song above!</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {recentGenerations.map((generation, index) => (
                      <div key={generation.task_id} className="space-y-3">
                        <div className="p-4 bg-gray-700/30 rounded-lg">
                          <div className="flex items-start justify-between mb-2">
                            <div className="flex-1 min-w-0">
                              <h4 className="text-white text-sm font-medium truncate">
                                {generation.title || 'Untitled Song'}
                              </h4>
                              <p className="text-gray-400 text-xs">
                                {formatDate(generation.created_at)}
                              </p>
                            </div>
                            {generation.status === 'completed' && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleDownload(generation.task_id)}
                                className="ml-2 border-gray-600 text-gray-300 hover:bg-gray-600"
                              >
                                <Download className="h-3 w-3" />
                              </Button>
                            )}
                          </div>
                          <div className="space-y-1">
                            <Badge variant="secondary" className="text-xs bg-purple-600/20 text-purple-300">
                              {generation.style}
                            </Badge>
                            <p className="text-gray-400 text-xs line-clamp-2">
                              {generation.lyrics.substring(0, 60)}...
                            </p>
                          </div>
                        </div>
                        {index < recentGenerations.length - 1 && (
                          <Separator className="bg-gray-700" />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="mt-20 border-t border-gray-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="text-center">
            <p className="text-gray-400">
              Powered by AI • Create unlimited music from your imagination
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;