const { withAndroidManifest, withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

module.exports = function withAndroidNetworkSecurity(config) {
  config = withAndroidManifest(config, (config) => {
    const application = config.modResults.manifest.application?.[0];
    if (!application) {
      throw new Error('Android application manifest entry was not found.');
    }

    application.$ = application.$ || {};
    application.$['android:usesCleartextTraffic'] = 'true';
    application.$['android:networkSecurityConfig'] = '@xml/network_security_config';

    return config;
  });

  config = withDangerousMod(config, [
    'android',
    async (config) => {
      const xmlDirectory = path.join(
        config.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'res',
        'xml'
      );

      fs.mkdirSync(xmlDirectory, { recursive: true });
      fs.writeFileSync(
        path.join(xmlDirectory, 'network_security_config.xml'),
        '<?xml version="1.0" encoding="utf-8"?>\n' +
          '<network-security-config>\n' +
          '  <base-config cleartextTrafficPermitted="true" />\n' +
          '</network-security-config>\n'
      );

      return config;
    },
  ]);

  return config;
};
