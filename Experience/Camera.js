import Experience from "./Experience.js"
import * as THREE from "three"
export default class Camera {
    constructor() {
        this.experience = new Experience();
        this.sizes = this.experience.sizes;
        this.scene = this.experience.scene;
        this.canvas = this.experience.canvas;




        this.createPerspectiveCamera();
        this.createOrthographicCamera();
        // (The template's OrbitControls on the unused perspective camera are gone: they
        // ran every frame and listened to the canvas for nothing.)
    }


    createPerspectiveCamera() {
        this.perspectiveCamera = new THREE.PerspectiveCamera(35, this.sizes.aspect, 0.1, 1000);

        this.scene.add(this.perspectiveCamera)
        this.perspectiveCamera.position.z = 12;
        this.perspectiveCamera.position.x = 29;
        this.perspectiveCamera.position.y = 14;
    }

    createOrthographicCamera() {
        this.orthographicCamera = new THREE.OrthographicCamera(
            (-this.sizes.aspect * this.sizes.frustrum) / 2,
            (this.sizes.aspect * this.sizes.frustrum) / 2,
            this.sizes.frustrum / 2,
            -this.sizes.frustrum / 2,
            -50,
            50
        );

        this.orthographicCamera.position.y = 2.2;
        this.orthographicCamera.position.z = 2.4;
        this.orthographicCamera.rotation.x = -Math.PI / 6;
        this.scene.add(this.orthographicCamera)

        //NOTE HELPER FOR SHOWING THE CAMERA
        // this.helper = new THREE.CameraHelper(this.orthographicCamera);
        // this.scene.add(this.helper);


        const size = 20;
        const divisions = 20;

        //NOTE HELPER FOR SHOWING THE GRID LIKE IN BLENDER
        // const gridHelper = new THREE.GridHelper(size, divisions);
        // this.scene.add(gridHelper);

        //NOTE HELPER FOR SHOWING THE AXES LIKE IN BLENDER
        // const axesHelper = new THREE.AxesHelper(10);
        // this.scene.add(axesHelper);
    }

    resize() {
        //updating perspectiveCamera on resize
        this.perspectiveCamera.aspect = this.sizes.aspect;
        this.perspectiveCamera.updateProjectionMatrix();

        //updating orthographicCamera on resize

        this.orthographicCamera.left = (-this.sizes.aspect * this.sizes.frustrum) / 2;
        this.orthographicCamera.right = (this.sizes.aspect * this.sizes.frustrum) / 2;
        this.orthographicCamera.top = this.sizes.frustrum / 2;
        this.orthographicCamera.bottom = -this.sizes.frustrum / 2;
        this.orthographicCamera.updateProjectionMatrix();
    }

    update() {
        // this.helper.matrixWorldNeedsUpdate = true;
        // this.helper.update();
        // this.helper.position.copy(this.orthographicCamera.position);
        // this.helper.rotation.copy(this.orthographicCamera.rotation);
    }
}