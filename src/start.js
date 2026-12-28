
    function fitInstalledPhone() {
      const style = document.documentElement.style;
      if (navigator.standalone && matchMedia('(orientation: portrait)').matches &&
          Math.abs(window.innerWidth - screen.width) <= 1 &&
          screen.height - window.innerHeight <= 80) {
        style.setProperty('--phone-height', screen.height + 'px');
      } else {
        style.removeProperty('--phone-height');
      }
    }
    fitInstalledPhone();
    window.addEventListener('resize', fitInstalledPhone);
    window.addEventListener('pageshow', fitInstalledPhone);

    if(readLocal('carsense.locked',0))lockedView();
    else {initializeCarSense();beginExtras();acceptLink();}
