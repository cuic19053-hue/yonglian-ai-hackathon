"""Serial offline browser regression. Keep the first-round evidence untouched."""
import os
from pathlib import Path
from tempfile import TemporaryDirectory

import browser
import transit_browser
import visual


def main():
    with TemporaryDirectory(dir=browser.ROOT) as tmp:
        for suite in (transit_browser, visual, browser):
            for key in ('TEMP', 'TMP', 'TMPDIR'):
                os.environ[key]=tmp
            suite.OUT=Path(tmp) / suite.__name__
            print('Running',suite.__name__)
            suite.main()


if __name__=='__main__':
    main()
