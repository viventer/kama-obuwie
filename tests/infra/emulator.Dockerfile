# Firebase Emulator Suite (Firestore, Auth, Storage) for the test infrastructure.
# The host has no Java, so the JRE comes from the Temurin image. Emulator jars are
# downloaded at build time, so a started container never needs the network.
FROM eclipse-temurin:21-jre AS jre

FROM node:22-bookworm-slim
COPY --from=jre /opt/java/openjdk /opt/java/openjdk
ENV JAVA_HOME=/opt/java/openjdk PATH=/opt/java/openjdk/bin:$PATH \
    FIREBASE_TOOLS_DISABLE_UPDATE_CHECK=true CI=true
RUN npm install -g firebase-tools@15.38.1 \
 && npm cache clean --force \
 && firebase setup:emulators:firestore \
 && firebase setup:emulators:storage \
 && firebase setup:emulators:ui || true
WORKDIR /srv
COPY firebase.json storage.rules ./
EXPOSE 20901 20902 20903 20904
CMD ["firebase", "emulators:start", "--project", "demo-kama-test", "--only", "firestore,auth,storage"]
