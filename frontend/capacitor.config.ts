const config = {
  appId: 'app.revon.food',
  appName: 'REVON',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    SplashScreen: {
      backgroundColor: '#FFF9F0',
      launchShowDuration: 1500,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#FFF9F0',
    },
  },
};

export default config;

